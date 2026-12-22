import React from "../react.js";
import { formatPrice, type SiteConfig } from "../config.js";
import {
  FREE_ONLINE_PROBLEMS,
  freeAllowance,
} from "../../../amp/src/learning/free-allowance.js";
import { Breadcrumbs, ResourceHero, LibraryCTA, appEntry } from "./shared.js";
export const plansMeta = {
  path: "/plans/",
  label: "AMP plans and access",
  title: "Start free. Continue per learner.",
  description:
    "Explore AMP’s free practice, individual and family access, unlimited personalized workbooks, tutor profiles and school plans.",
};
export function PlansPage({ config }: { config: SiteConfig }) {
  return (
    <article className="resource-page">
      <Breadcrumbs items={[{ label: "Plans and access" }]} />
      <ResourceHero meta={plansMeta}>
        <p>
          Every plan is the whole of AMP: practice, lessons, explanations and
          workbooks, from counting to precalculus.
        </p>
      </ResourceHero>
      <section className="feature-band">
        <h2>Try AMP free. No credit card.</h2>
        <p>
          Your free access includes {FREE_ONLINE_PROBLEMS} online answers or
          skips and {freeAllowance(0, 0).workbooks.total} personalized
          workbooks.
        </p>
        <a className="button" href={appEntry(config)}>
          Start free practice ↗
        </a>
      </section>
      <section className="resource-section">
        <h2>Unlimited practice. Infinite workbooks.</h2>
        <div className="plans">
          {config.plans.length ? (
            config.plans.map((plan) => (
              <article className="plan" key={plan.interval}>
                <h3>
                  {plan.interval === "year"
                    ? "Annual access"
                    : "Monthly access"}
                </h3>
                <p className="price">
                  {formatPrice(plan)}
                  <span> / {plan.interval}</span>
                </p>
                <p>
                  Per learner.{" "}
                  {plan.renews
                    ? `Renews each ${plan.interval} until cancelled.`
                    : `One ${plan.interval} of access. Does not automatically renew.`}
                </p>
                <a className="button" href={appEntry(config)}>
                  Choose in AMP ↗
                </a>
              </article>
            ))
          ) : (
            <article className="plan">
              <h3>Choose your access in AMP.</h3>
              <p>Current plans and prices are shown before checkout.</p>
              <a className="button" href={appEntry(config)}>
                Explore plans ↗
              </a>
            </article>
          )}
          <aside className="plan-note">
            <p>
              <strong>30-day full refund for personal payments.</strong>{" "}
              Education-fund refunds follow the original purchase route.
            </p>
            <a href="/legal/refund/">Read the refund policy ↗</a>
            <p>Using education funds?</p>
            <a href="/esa/">Find your program ↗</a>
          </aside>
        </div>
      </section>
      <section className="resource-section">
        <h2>Who each license covers.</h2>
        <div className="level-cards">
          <section className="level-card">
            <p className="eyebrow">Families</p>
            <p>
              One child, plus practice for the purchasing parent and one invited
              second parent. Each additional child needs a license.
            </p>
            <a href="/parents/">Parents’ questions →</a>
          </section>
          <section className="level-card">
            <p className="eyebrow">Adults</p>
            <p>Your own learning and your practice profiles.</p>
            <a href="/adult-learners/">For adult learners →</a>
          </section>
          <section className="level-card">
            <p className="eyebrow">Tutors</p>
            <p>
              Practice profiles at any level, and their workbooks. Students who
              keep their own progress need their own access.
            </p>
            <a href="/tutors/">For tutors →</a>
          </section>
          <section className="level-card">
            <p className="eyebrow">Schools</p>
            <p>Licensed students, and practice for their teachers.</p>
            <a href="/schools/">For schools →</a>
          </section>
        </div>
      </section>
      <LibraryCTA config={config} />
    </article>
  );
}
