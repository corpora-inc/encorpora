import { catalog, type RewardItem, type Slot } from "../../../rewards/catalog";
import { ItemThumb } from "./ItemThumb";
import styles from "./Studio.module.css";

/* What every studio shares: the learner's (StudioScreen.tsx) and the public
   avatar maker (features/public-arcade/AvatarMaker.tsx). The layout is
   Studio.module.css. */

/** A tile's drawing, in CSS pixels. */
const THUMB = 80;

/** One thing on the shelf: an item, or a group of its colours. */
export type Tile = { key: string; items: RewardItem[] };

/** A slot's items as tiles, those `has` lists: one per item, or one per
 * colour group. */
export function tilesFor(slot: Slot, has: (id: string) => boolean): Tile[] {
  const tiles: Tile[] = [];
  const groups = new Map<string, Tile>();
  for (const item of catalog) {
    if (item.slot !== slot || !has(item.id)) continue;
    if (!item.group) {
      tiles.push({ key: item.id, items: [item] });
      continue;
    }
    let tile = groups.get(item.group);
    if (!tile) {
      tile = { key: item.group, items: [] };
      groups.set(item.group, tile);
      tiles.push(tile);
    }
    tile.items.push(item);
  }
  return tiles;
}

/** The shelf: a slot's tiles, the one on the avatar pressed. */
export function Shelf({
  label,
  tiles,
  selected,
  skin,
  face,
  note,
  onPick,
}: {
  label: string;
  tiles: readonly Tile[];
  /** What the avatar has on in this slot. */
  selected: RewardItem | null;
  skin: RewardItem;
  /** The colour a group shows while none of it is on: the first, unless
   * this names another. */
  face?: (tile: Tile) => RewardItem | undefined;
  /** The line under a tile's name; every tile keeps its place. */
  note?: (item: RewardItem, tile: Tile) => string;
  onPick: (item: RewardItem) => void;
}) {
  return (
    <ul className={styles.items} aria-label={label}>
      {tiles.map((tile) => {
        const isOn = tile.items.some((i) => i.id === selected?.id);
        const item =
          tile.items.find((i) => i.id === selected?.id) ??
          face?.(tile) ??
          tile.items[0]!;
        return (
          <li key={tile.key}>
            <button
              type="button"
              className={styles.item}
              aria-pressed={isOn}
              onClick={() => onPick(item)}
            >
              <ItemThumb item={item} skin={skin} size={THUMB} />
              <span className={styles.itemName}>{item.name}</span>
              {note && (
                <span className={styles.itemNote}>{note(item, tile)}</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The shown item's colours, a rail along the stage's edge: over the
 * stage, so a group of any size moves nothing.
 */
export function Colours({
  item,
  tile,
  onPick,
}: {
  item: RewardItem | null;
  tile: Tile | undefined;
  onPick: (item: RewardItem) => void;
}) {
  const options = tile && tile.items.length > 1 ? tile.items : [];
  if (!options.length) return null;
  return (
    <div className={styles.swatches} role="group" aria-label="Colours">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={styles.swatch}
          aria-label={option.variant ?? option.name}
          aria-pressed={option.id === item?.id}
          onClick={() => onPick(option)}
        >
          <span
            className={styles.swatchColor}
            style={{ background: option.art.colors.main }}
          />
        </button>
      ))}
    </div>
  );
}
