import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSessionOrNull } from "../../lib/session";
import { Menu, MenuItem } from "../../ui/Menu";
import { PlaceName } from "../../ui/PlaceName";
import { childPath } from "../spaces/identity";
import { placesOptions } from "../spaces/places";
import type { SpaceDescriptor } from "../spaces/resolve";
import styles from "./PlaceSwitcher.module.css";

type Row = { id: string; name: string; detail: string; path: string };
const KIND = {
  district: "District",
  school: "School",
  family: "Family",
} as const;

/**
 * The place's name in the bar, where it has places over it or, a district's,
 * schools in it: a menu of those, the one on screen marked. A leader inside a
 * school goes to the district, or straight to its next school; inside a class,
 * to the school. A parent on a child's screens goes to the family, or straight
 * to another child's page. Every other place, a person's own list, is the
 * drawer's switcher. With nowhere to go it is only the name.
 */
export function PlaceMenu({ space }: { space: SpaceDescriptor }) {
  const session = useSessionOrNull();
  // Read by the bar already (`usePlaces`): asked for once.
  const places = useQuery({
    ...placesOptions(session ?? { accountId: "", token: "" }),
    enabled: false,
  }).data;
  const named = (mark?: ReactNode) => (
    <PlaceName name={space.label!} short={space.shortLabel} mark={mark} />
  );
  if (space.space === "family") {
    // A child's screens (spaces/resolve.ts `above`): the family over them,
    // then the family's children, each at the screen that is open (the
    // space's own destinations: across keeps Pathways or Inventory).
    const child = space.learner;
    const family = space.family.id;
    if (!child || !family || !space.above.length) return named();
    return (
      <Places
        label={space.label!}
        named={named}
        here={child.id}
        rows={[
          ...space.above.map(({ kind, ...place }) => ({
            ...place,
            detail: KIND[kind],
          })),
          ...space.learners.map((kid) => ({
            id: kid.id,
            name: kid.name,
            detail: "",
            path:
              space.destinations.find((entry) => entry.id === `child:${kid.id}`)
                ?.path ?? childPath(family, kid.id).slice(1),
          })),
        ]}
      />
    );
  }
  if (space.space !== "school" && space.space !== "classroom") return named();
  const org = space.org;
  const onSchool = space.space === "school";
  const top = onSchool ? (space.above.at(-1)?.id ?? org.id) : null;
  const schools: Row[] = (places?.schools ?? [])
    .filter((school) => top && school.parentId === top)
    .map((school) => ({
      id: school.id,
      name: school.name,
      detail: "School",
      path: `school/${school.id}`,
    }));
  const here: Row = onSchool
    ? {
        id: org.id,
        name: org.name ?? "",
        detail: org.kind === "school" ? "School" : "District",
        path: `school/${org.id}`,
      }
    : {
        id: space.class.id,
        name: space.shortLabel ?? space.label!,
        detail: "Class",
        path: `school/${org.id}/classes/${space.class.id}/today`,
      };
  const over = space.above.map(({ kind, ...place }) => ({
    ...place,
    detail: KIND[kind],
  }));
  const rows: Row[] = [
    ...over,
    ...(schools.some((school) => school.id === here.id) ? [] : [here]),
    ...schools,
  ];
  return (
    <Places label={space.label!} named={named} here={here.id} rows={rows} />
  );
}

/** The menu under the name: each place, the one on screen checked. Fewer
 * than two places is only the name. */
function Places({
  label,
  named,
  here,
  rows,
}: {
  label: string;
  named: (mark?: ReactNode) => ReactNode;
  here: string;
  rows: Row[];
}) {
  const navigate = useNavigate();
  if (rows.length < 2) return named();
  return (
    <Menu
      align="start"
      aria-label={`${label}: go to another place`}
      triggerClassName={styles.barTrigger}
      showChevron={false}
      label={named(
        <svg
          className={styles.barChevron}
          viewBox="0 0 12 12"
          aria-hidden="true"
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>,
      )}
    >
      {rows.map((row) => {
        const current = row.id === here;
        return (
          <MenuItem
            key={row.id}
            onSelect={() => {
              if (!current)
                void navigate({ to: "/$", params: { _splat: row.path } });
            }}
          >
            <span className={styles.item} data-place={row.id}>
              <span className={styles.name}>{row.name}</span>
              {(row.detail || current) && (
                <span className={styles.detail}>
                  {row.detail}
                  {current && (
                    <span className={styles.hidden}>
                      {row.detail ? ", open now" : "Open now"}
                    </span>
                  )}
                </span>
              )}
            </span>
            <svg
              className={styles.check}
              viewBox="0 0 16 16"
              aria-hidden="true"
              data-here={current || undefined}
            >
              <path d="m3.5 8.5 3 3 6-7" />
            </svg>
          </MenuItem>
        );
      })}
    </Menu>
  );
}
