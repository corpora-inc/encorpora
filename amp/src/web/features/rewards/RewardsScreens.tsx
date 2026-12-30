import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { EmptyState } from "../../ui/EmptyState";
import { FamilyFrame, useFamilyPlace } from "../family/FamilyFrame";
import { ClassFrame } from "../school/classes/ClassFrame";
import { PageHead } from "../school/parts";
import {
  playStarts,
  RewardsControls,
  rewardWords,
  useRewardClass,
} from "./RewardsControls";
import { FamilyGamesReport, RewardsReport } from "./RewardsReport";
import styles from "./Rewards.module.css";

/* The rewards report's screens, one chunk the router loads on its own. */

function Unavailable() {
  return <EmptyState title="Games aren’t open to this class yet" />;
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
        <PageHead title="Games" />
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

/** `/family/<family>/rewards`: a family's Games, all of it in one place:
 * what each child has to play and played, then the limits, the games and
 * what earns them. */
export function FamilyRewardsScreen() {
  const place = useFamilyPlace();
  const own = place.own;
  const read = useRewardClass(own?.id ?? "");
  // The children in one order everywhere: Today's.
  const order = (place.data?.children ?? []).map(
    (child) => child.classes.find((entry) => entry.id === own?.id)?.personId,
  );
  const rewards = read && {
    ...read,
    students: [...read.students].sort(
      (a, b) => order.indexOf(a.id) - order.indexOf(b.id),
    ),
  };
  // Whether the children are above the switch is settled as the page opens:
  // turned off here, they stay, each Off; turned on here, they come with the
  // next visit. The switch never moves from under the hand that pressed it.
  const on = !!rewards?.settings.enabled;
  const [listed, setListed] = useState<boolean | null>(null);
  if (rewards && listed === null) setListed(on);
  return (
    <FamilyFrame place={place} title="Games">
      {place.data &&
        (own && rewards ? (
          <div className={styles.screen} data-family-games-page="">
            {listed && rewards.students.length > 0 && (
              <FamilyGamesReport
                classId={own.id}
                on={on}
                entry={playStarts(rewards)}
                order={order}
              />
            )}
            <RewardsControls
              classId={own.id}
              rewards={rewards}
              words={rewardWords("family")}
            />
          </div>
        ) : (
          <EmptyState title="Games aren’t open to your family yet" />
        ))}
    </FamilyFrame>
  );
}
