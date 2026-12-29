import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSessionOrNull } from "../../lib/session";
import { Menu, MenuItem } from "../../ui/Menu";
import { PlaceName } from "../../ui/PlaceName";
import { placesOptions } from "../spaces/places";
import type { SpaceDescriptor } from "../spaces/resolve";
import styles from "./PlaceSwitcher.module.css";

type Row = { id: string; name: string; detail: string; path: string };
const KIND = { district: "District", school: "School" } as const;

/**
 * The place's name in the bar, where it has places over it or, a district's,
 * schools in it: a menu of those, the one on screen marked. A leader inside a
 * school goes to the district, or straight to its next school; inside a class,
 * to the school. Every other place, a person's own list, is the drawer's
 * switcher. With nowhere to go it is only the name.
 */
export function PlaceMenu({ space }: { space: SpaceDescriptor }) {
  const session = useSessionOrNull();
  const navigate = useNavigate();
  // Read by the bar already (`usePlaces`): asked for once.
  const places = useQuery({
    ...placesOptions(session ?? { accountId: "", token: "" }),
    enabled: false,
  }).data;
  const named = (mark?: ReactNode) => (
    <PlaceName name={space.label!} short={space.shortLabel} mark={mark} />
  );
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
  if (rows.length < 2) return named();
  return (
    <Menu
      align="start"
      aria-label={`${space.label}: go to another place`}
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
        const current = row.id === here.id;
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
              <span className={styles.detail}>
                {row.detail}
                {current && <span className={styles.hidden}>, open now</span>}
              </span>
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
