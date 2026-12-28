import { useParams } from "@tanstack/react-router";
import { EmptyState } from "../../ui/EmptyState";
import { FamilyFrame, useFamilyPlace } from "../family/FamilyFrame";
import { ClassFrame } from "../school/classes/ClassFrame";
import { PageHead } from "../school/parts";
import { rewardWords, useRewardClass } from "./RewardsControls";
import { RewardsReport } from "./RewardsReport";
import styles from "./Rewards.module.css";

/* The rewards report's screens, one chunk the router loads on its own. */

function Unavailable() {
  return (
    <EmptyState title="Rewards aren’t on here">
      Rewards aren’t open to this class yet.
    </EmptyState>
  );
}

/** `/school/<org>/classes/<class>/rewards`: the class's report. */
export function ClassRewardsScreen() {
  const params = useParams({ from: "/school/$org/classes/$class/rewards" });
  const rewards = useRewardClass(params.class);
  return (
    <ClassFrame
      org={params.org}
      classId={params.class}
      loading={false}
      tab="rewards"
    >
      <div className={styles.screen}>
        <PageHead title="Time in rewards" />
        {rewards ? (
          <RewardsReport
            classId={params.class}
            words={rewardWords("class")}
            expected={rewards.students.length}
          />
        ) : (
          <Unavailable />
        )}
      </div>
    </ClassFrame>
  );
}

/** `/family/<family>/rewards`: the family's report, over its own class. */
export function FamilyRewardsScreen() {
  const place = useFamilyPlace();
  const own = place.own;
  const rewards = useRewardClass(own?.id ?? "");
  return (
    <FamilyFrame place={place} title="Time in rewards">
      {place.data &&
        (own && rewards ? (
          <RewardsReport
            classId={own.id}
            words={rewardWords("family")}
            expected={rewards.students.length}
          />
        ) : (
          <Unavailable />
        ))}
    </FamilyFrame>
  );
}
