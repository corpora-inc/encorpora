import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import { fixture, enabled } from "./helpers/advertising.js";
import { registerAcquisitionRoutes } from "../src/advertising/acquisition.js";
import { registerAnalyticsRoutes } from "../src/analytics/routes.js";
import {
  collectSignupConversions,
  deliverSignupConversion,
} from "../src/advertising/signup-measurement.js";
import { googleSignupRequest } from "../src/advertising/google-data-manager.js";
import {
  completeSignup,
  createSignupIntent,
  markSignupVerified,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import { entryContext } from "../src/analytics/entry-context.js";
import { fundedAttribution } from "../src/web/lib/funded-entry.js";

/*
 * A search ad tied to no funding program, landing on the home page: what
 * the app sends (lib/openai-acquisition.ts, lib/analytics.ts), through the
 * real routes and database. The arrival is filed under `ad:<campaign>` in
 * the scorecard; the Google click is kept with no campaign labels; the
 * verified signup is exported to Google with that click, and nothing
 * anywhere is funded attribution.
 */

const scorecard = readFile(
  new URL("../scripts/monetization-scorecard.sql", import.meta.url),
  "utf8",
);
const home = "https://amp.corpora.inc";

const campaigns = [
  "programs-search",
  "free-search",
  "research-search",
  "parents-video",
  "parents-social",
  "world-search",
  "growth-pmax",
  "aln-pilot",
];
const search = (campaign: string) =>
  `?gclid=Programless_Click&utm_campaign=${campaign}&utm_source=google&utm_medium=cpc`;

test(
  "a search ad tied to no program, to the home page: arrival under its campaign, its Google click exported at signup",
  enabled,
  async () =>
    fixture(async (pool) => {
      const app = Fastify();
      try {
        await registerAcquisitionRoutes(app, {
          pool,
          origin: "https://corpora.inc",
        });
        await registerAnalyticsRoutes(app, { pool });

        // 1. Each campaign's arrival on the home page (the pitch) and on the
        // skill map, signed out, as the app records each.
        const landings = [
          [{ event: "pitch_view" }],
          [
            {
              event: "page_view",
              props: { screen: "pathways", page: "other" },
              id: randomUUID(),
              sessionId: randomUUID(),
            },
          ],
        ];
        for (const campaign of campaigns)
          for (const events of landings) {
            const arrival = await app.inject({
              method: "POST",
              url: "/api/v1/events",
              payload: {
                visitorId: randomUUID(),
                context: entryContext({
                  search: search(campaign),
                  hostname: "amp.corpora.inc",
                  referrer: "https://www.google.com/",
                  width: 1200,
                  coarse: false,
                }),
                traffic: "external",
                events: events.map((e) => ({ ...e, at: Date.now() })),
              },
            });
            assert.equal(arrival.statusCode, 202, arrival.body);
          }
        const rows = (await pool.query(await scorecard)).rows as {
          week: string;
          source: string;
          visitors: number;
        }[];
        for (const campaign of campaigns)
          assert.ok(
            rows.some(
              (row) =>
                row.week !== "all" &&
                row.source === `ad:${campaign}` &&
                row.visitors === landings.length,
            ),
            `${campaign}: ${JSON.stringify(rows)}`,
          );

        const campaign = "programs-search";
        const query = Object.fromEntries(new URLSearchParams(search(campaign)));
        // 2. The click, as the home page sends it: a funded campaign's
        // labels only, so none here.
        assert.equal(fundedAttribution(query), undefined);
        const capture = await app.inject({
          method: "POST",
          url: "/api/v1/advertising/acquisition",
          headers: { origin: home },
          payload: {
            sourcePath: "/",
            clicks: [
              {
                provider: "google",
                identifiers: { gclid: "Programless_Click" },
              },
            ],
            labels: fundedAttribution(query),
          },
        });
        assert.equal(capture.statusCode, 204, capture.body);
        assert.deepEqual(
          (
            await pool.query(
              "SELECT source_url,campaign_labels FROM amp_ad_click_evidence",
            )
          ).rows,
          [{ source_url: `${home}/`, campaign_labels: {} }],
        );
        const cookie = String(capture.headers["set-cookie"]).split(";")[0]!;

        // 3. A new parent account from that browser, then verified.
        const intent = await createSignupIntent(
          pool,
          {
            newsletter: false,
            notice: signupNotice,
            campaign: { campaign, source: "google", medium: "cpc" },
          },
          cookie,
        );
        await pool.query(
          "INSERT INTO amp_auth_users(id,name,email,\"emailVerified\") VALUES ('searcher','Parent','searcher@example.invalid',true)",
        );
        await completeSignup(pool, `amp.parent-signup=${intent}`, "searcher");
        await markSignupVerified(pool, "searcher");
        assert.deepEqual(
          (
            await pool.query(
              "SELECT p.program,p.campaign,p.new_account,j.account_id FROM amp_parent_followups p JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id WHERE p.user_id='searcher'",
            )
          ).rows,
          [
            {
              program: null,
              // The arrival's label, with no program.
              campaign: { campaign, source: "google", medium: "cpc" },
              new_account: true,
              account_id: "amp|searcher",
            },
          ],
        );

        // 4. "AMP | Verified parent signup" goes to Google with the click.
        const measurement = {
          enabled: true,
          destination: {
            conversionCustomerId: "1234567890",
            conversionActionId: "1234",
          },
        };
        assert.equal(await collectSignupConversions(pool, measurement), 1);
        let transmitted: unknown;
        assert.equal(
          await deliverSignupConversion(pool, measurement, {
            signup: async (input) => {
              transmitted = googleSignupRequest(
                measurement.destination,
                input,
                "ingest",
              );
              return {
                kind: "accepted",
                requestId: "synthetic",
                destinationFingerprint: "synthetic",
                submittedRecords: 1,
                fieldWarningCount: 0,
              };
            },
          }),
          true,
        );
        const sent = JSON.stringify(transmitted);
        assert.match(sent, /Programless_Click/);
        assert.doesNotMatch(
          sent,
          new RegExp(`${campaign}|example\\.invalid|searcher|conversionValue`),
        );
        assert.equal(
          (
            await pool.query(
              "SELECT count(*)::int AS n FROM amp_google_signup_exports WHERE user_id='searcher' AND receipt IS NOT NULL AND stopped_reason IS NULL",
            )
          ).rows[0].n,
          1,
        );
      } finally {
        await app.close();
      }
    }),
);
