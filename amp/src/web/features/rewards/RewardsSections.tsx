import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { Disclosure } from "../../ui/Disclosure";
import { PageSection } from "../../ui/PageSection";
import { RowLink, RowList } from "../../ui/RowList";
import type { FamilyPlace } from "../family/FamilyFrame";
import schoolStyles from "../school/School.module.css";
import { OWN_REWARDS } from "./api";
import {
  dayLimit,
  RewardsControls,
  rewardWords,
  useRewardClass,
} from "./RewardsControls";
import styles from "./Rewards.module.css";

/** The report's address for a teacher's class, and for a family. */
export const classRewardsPath = (org: string, classId: string) =>
  `school/${org}/classes/${classId}/rewards`;
export const familyRewardsPath = (family: string) => `family/${family}/rewards`;

function ReportLink({ to, whose }: { to: string; whose: "class" | "family" }) {
  return (
    <RowList label="Games report">
      <RowLink
        title="Who played"
        meta={`Time practiced, earned and played, for each ${rewardWords(whose).one}`}
        to={to}
        data-rewards-report-link=""
      />
    </RowList>
  );
}

/**
 * A class's Settings → Games, for its teacher (and a tutor's group): the
 * controls and the way to the report. Nothing at all where rewards aren't
 * open to the class, so the page is as it was.
 */
export function ClassRewardsSection({
  orgId,
  classId,
  family,
}: {
  orgId: string;
  classId: string;
  family: boolean;
}) {
  const rewards = useRewardClass(classId);
  const whose = family ? "family" : "class";
  if (!rewards) return null;
  return (
    <section
      className={`${schoolStyles.settingsSection} ${styles.section}`}
      aria-labelledby="class-rewards"
      data-rewards-section=""
      data-rows-end=""
    >
      <h2 id="class-rewards">Games</h2>
      <RewardsControls
        classId={classId}
        rewards={rewards}
        words={rewardWords(whose)}
      />
      {rewards.settings.enabled && (
        <div className={styles.report}>
          <ReportLink to={classRewardsPath(orgId, classId)} whose={whose} />
        </div>
      )}
    </section>
  );
}

/**
 * Your own rewards (docs/rewards.md, "Your own rewards"): the same controls
 * for the account's own practice, on its Settings (`/account`), and under the
 * family's for a parent who practices too. Nothing without a practice of your
 * own, or where rewards aren't open to it. `folded`: under the family's own
 * row, one row more, opened when it is wanted (a link to it opens it).
 */
export function OwnRewardsSection({ folded = false }: { folded?: boolean }) {
  const session = useSession();
  const asked = useLocation({
    select: (location) => location.hash === "own-rewards",
  });
  const me = useQuery(meOptions(session)).data;
  const practice = me?.signedIn ? me.adultPractice : undefined;
  const rewards = useRewardClass(
    practice?.learner && practice.rewards ? OWN_REWARDS : "",
  );
  if (!rewards) return null;
  const controls = (
    <RewardsControls
      classId={OWN_REWARDS}
      rewards={rewards}
      words={rewardWords("own")}
    />
  );
  if (folded)
    return (
      <div id="own-rewards" data-own-rewards-section="">
        <Disclosure summary="Your own games" defaultOpen={asked}>
          {controls}
        </Disclosure>
      </div>
    );
  return (
    <PageSection
      title="Games"
      titleId="own-rewards"
      className={styles.section}
      data-own-rewards-section=""
    >
      {controls}
    </PageSection>
  );
}

/**
 * A family's Settings → Games: one row, saying how they stand, to the
 * family's Games page, where everything about them is. Nothing where they
 * aren't open to the family.
 */
export function FamilyRewardsSection({ place }: { place: FamilyPlace }) {
  return (
    <>
      <ChildrenRewards place={place} />
      <OwnRewardsSection folded />
    </>
  );
}
function ChildrenRewards({ place }: { place: FamilyPlace }) {
  const own = place.own;
  const rewards = useRewardClass(own?.id ?? "");
  if (!own || !rewards || !place.family) return null;
  return (
    <PageSection
      title="Games"
      titleId="family-rewards"
      className={styles.section}
      data-rewards-section=""
    >
      <RowList label="Games">
        <RowLink
          title={rewards.settings.enabled ? "On" : "Off"}
          meta={
            rewards.settings.enabled
              ? rewards.canEdit
                ? `${dayLimit(rewards)}. Choose games, limits and days`
                : dayLimit(rewards)
              : "Practice earns the time to play"
          }
          to={familyRewardsPath(place.family)}
          data-rewards-report-link=""
        />
      </RowList>
    </PageSection>
  );
}
