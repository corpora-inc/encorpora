import { signedUpFromGames } from "../parent-followup/repository.js";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import type { AccountMail, LinkedMessage } from "../email/email.js";
import type { FamilyRepository } from "../family/repository.js";
import type { Authenticator } from "../server/auth.js";
import { acquisitionToken } from "../advertising/acquisition.js";
import { advertisingOptOut } from "../advertising/permission-contracts.js";
import { fixedWindow } from "../server/rate-limits.js";
import { INQUIRY_MAILBOX } from "../schools/share-routes.js";
import { acceptShownTerms, setDataUse } from "./data-use.js";
import { JoinError, joinStudy, stopSharing, studyState } from "./join.js";
import { placeShown, restorePlace } from "./place.js";
import { JOIN_STUDY, joinRoles, type JoinApplication } from "./join-terms.js";
import { pilotBands, pilotPlaces, pilotSettings, pilotTests } from "./pilot.js";

/** Notices to the mailbox per hour, from everyone. Past it, joining still
 * works and only the notices stop. */
export const JOIN_NOTICES_PER_HOUR = 60;

/** The notice to the company mailbox when an account joins: who, and the
 * application's answers, where the pilot list's and the schools' leads
 * arrive. The person who joined gets no mail from this. */
export function joinNotice(
  application: JoinApplication,
  email: string | null,
  origin: string,
): LinkedMessage {
  const named = <T extends Record<string, string>>(
    choices: T,
    picked: readonly string[] = [],
  ) => picked.map((key) => choices[key] ?? key).join(", ");
  const a = application;
  return {
    subject: `Joined the study: ${joinRoles[a.role]}, ${a.learners} ${a.learners === 1 ? "learner" : "learners"}`,
    text: [
      `${email ?? "An account without a confirmed address"} joined the study and agreed to share practice records.`,
      [
        `Who: ${joinRoles[a.role]}`,
        a.role === "learner"
          ? ""
          : `Learners: ${a.learners}, grades ${named(pilotBands, a.bands)}`,
        `Setting: ${pilotSettings[a.setting]}`,
        `Where: ${pilotPlaces[a.place] ?? a.place}`,
        `Tests: ${a.tests?.length ? named(pilotTests, a.tests) : "none given"}`,
        a.source ? `Heard from: ${a.source}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    ].join("\n\n"),
    url: `${origin}/research/pilot`,
    action: "Open the study page",
  };
}

/** Signed in: join the study (`/research/pilot`), or stop sharing (Account,
 * Privacy). Joining answers with the account's place in the study, or,
 * with every place taken, `{ study, full: true, places }`. */
export async function registerResearchJoinRoutes(
  app: FastifyInstance,
  options: {
    pool: Pick<Pool, "query">;
    families: FamilyRepository;
    authenticate: Authenticator;
    origin: string;
    mail?: AccountMail;
  },
) {
  const hourly = fixedWindow(60 * 60_000);
  await app.register(async (scope) => {
    scope.addHook("onRequest", async (_request, reply) => {
      reply
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff");
    });
    scope.setErrorHandler((error, request, reply) => {
      if (error instanceof JoinError)
        return reply.code(error.statusCode).send({ error: error.code });
      if (error instanceof z.ZodError)
        return reply.code(400).send({ error: "invalid_join" });
      // A lock waited for too long (the account's, or the study's count
      // of places): nothing was decided, so the page says to try again,
      // never that the account can't join.
      if ((error as { code?: string }).code === "55P03")
        return reply.code(503).send({ error: "join_busy" });
      const status = (error as { statusCode?: number }).statusCode ?? 500;
      if (status === 401)
        return reply.code(401).send({ error: "sign_in_required" });
      if (status === 429)
        return reply.code(429).send({ error: "too_many_requests" });
      if (status >= 400 && status < 500)
        return reply.code(status).send({ error: "invalid_join" });
      // The code only: a database error's detail can quote the row.
      request.log.error(
        { code: (error as { code?: string }).code ?? null },
        "Study join not saved",
      );
      return reply.code(503).send({ error: "join_unavailable" });
    });
    scope.post(
      "/api/v1/research/join",
      {
        bodyLimit: 8192,
        config: { rateLimit: { max: 20, timeWindow: "1 hour" } },
      },
      async (request) => {
        const account = await options.authenticate(request);
        // The ad click this join came from, if any; none under Global
        // Privacy Control (docs/signup-conversions.md), and none for an
        // account made from the children's games.
        const joined = await joinStudy(
          options.families,
          account,
          request.body,
          advertisingOptOut(request.headers) ||
            (await signedUpFromGames(options.pool, account))
            ? null
            : acquisitionToken(request.headers),
        );
        // Every place taken (docs/research-join.md, "Places"): an answer the
        // page words, not an error. Nothing was granted or recorded as a
        // choice, and nobody is told.
        if (joined.full)
          return { study: JOIN_STUDY, full: true, places: joined.places };
        if (
          joined.joined &&
          options.mail &&
          hourly.consume("notices", JOIN_NOTICES_PER_HOUR)
        ) {
          // The address only when the account confirmed it.
          const email = account.startsWith("amp|")
            ? ((
                await options.pool.query<{ email: string }>(
                  'SELECT email FROM amp_auth_users WHERE id=$1 AND "emailVerified"',
                  [account.slice(4)],
                )
              ).rows[0]?.email ?? null)
            : null;
          // Joined; a notice that doesn't send loses nothing.
          await options
            .mail(
              INQUIRY_MAILBOX,
              joinNotice(joined.application, email, options.origin),
            )
            .catch((error: Error) =>
              console.error("[research] join notice not sent", {
                message: error.message,
              }),
            );
        }
        return joined.state;
      },
    );
    scope.post(
      "/api/v1/research/join/stop",
      { config: { rateLimit: { max: 20, timeWindow: "1 hour" } } },
      async (request) => {
        const account = await options.authenticate(request);
        return stopSharing(options.families, account);
      },
    );
    // Takes a lapsed place back (docs/research-join.md, "Taking a place
    // back"): the account's study state, or that every place is taken.
    scope.post(
      "/api/v1/research/place/restore",
      {
        bodyLimit: 1024,
        config: { rateLimit: { max: 20, timeWindow: "1 hour" } },
      },
      async (request) => {
        const account = await options.authenticate(request);
        const restored = await restorePlace(options.families, account);
        if (restored.full)
          return { study: JOIN_STUDY, full: true, places: restored.places };
        return (await studyState(options.pool, account))!;
      },
    );
    // The place card is on the signed-in account's screen (web
    // StudyPlaceCard): for an account with no confirmed address that is
    // when it was told, and its notice's days run from now.
    scope.post(
      "/api/v1/research/place/shown",
      {
        bodyLimit: 1024,
        config: { rateLimit: { max: 60, timeWindow: "1 hour" } },
      },
      async (request) => {
        const account = await options.authenticate(request);
        await placeShown(options.families, account);
        const state = await studyState(options.pool, account);
        if (!state) throw new JoinError(404, "not_in_study");
        return state;
      },
    );
    // Research use of practice records (docs/data-use.md): the ask's yes or
    // no, and the switch in Account, Privacy. An adult's session only: the
    // authenticator refuses a student's.
    scope.post(
      "/api/v1/research/data-use",
      {
        bodyLimit: 1024,
        config: { rateLimit: { max: 60, timeWindow: "1 hour" } },
      },
      async (request) => {
        const account = await options.authenticate(request);
        return setDataUse(options.families, account, request.body);
      },
    );
    scope.post(
      "/api/v1/research/data-use/terms",
      {
        bodyLimit: 1024,
        config: { rateLimit: { max: 60, timeWindow: "1 hour" } },
      },
      async (request) => {
        const account = await options.authenticate(request);
        return acceptShownTerms(options.families, account, request.body);
      },
    );
  });
}
