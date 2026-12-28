import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { buttonClass } from "../../ui/Button";
import { OrgExperienceSection } from "./classroom/ExperienceScreens";
import { SchoolGames } from "./classroom/SchoolGames";
import { WeeklyTargetSection } from "./classroom/WeeklyTargetSection";
import { currentSession, orgOptions } from "./api";
import { CurriculumSlot } from "./curriculum/CurriculumSlot";
import { OrgFrame } from "./OrgFrame";
import { PageHead } from "./parts";
import { adoptPath, orgPath } from "./paths";
import styles from "./School.module.css";

/**
 * `/school/$org/settings`: a school's or district's general settings: the
 * weekly target, games and what students see. Its calendar, license, privacy and
 * integrations are tabs of their own (features/spaces/tabs.ts). A class's
 * Settings holds only that class's overrides.
 */
export function OrgSettingsScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const org = useQuery(orgOptions(currentSession(), orgId)).data;
  const can = new Set(org?.can ?? []);
  return (
    <OrgFrame orgId={orgId} nav="settings" title="Settings">
      <div className={styles.settingsPage}>
        <PageHead title="Settings" />
        {can.has("settings.read") && org?.kind !== "family" && (
          <WeeklyTargetSection
            orgId={orgId}
            more={
              org?.kind === "school" && can.has("settings.write") ? (
                <SchoolGames orgId={orgId} />
              ) : undefined
            }
          />
        )}
        {can.has("settings.read") && <CurriculumSlot kind="org" id={orgId} />}
        {can.has("settings.read") && <OrgExperienceSection orgId={orgId} />}
        {/* A district brings in schools that already use AMP; the school
            approves from the link (docs/schools.md). */}
        {org?.kind === "district" && can.has("schools.add") && (
          <section
            className={styles.settingsSection}
            aria-labelledby="settings-schools"
          >
            <h2 id="settings-schools">Schools</h2>
            <div>
              <Link
                to="/$"
                params={{ _splat: adoptPath(orgId, true) }}
                className={buttonClass("secondary")}
              >
                Invite a school
              </Link>
            </div>
          </section>
        )}
        {/* Privacy and Integrations are the sub-tabs above, not links here. */}
      </div>
    </OrgFrame>
  );
}
