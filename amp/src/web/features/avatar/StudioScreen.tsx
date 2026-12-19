import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  catalog,
  catalogItem,
  type RewardItem,
  type Slot,
} from "../../../rewards/catalog";
import {
  isRequired,
  outfitKey,
  resolveOutfit,
  wearable,
  withItem,
  type Outfit,
} from "../../../rewards/outfit";
import { useSession } from "../../lib/session";
import { reactionSound, studioSound } from "./sound";
import { Button } from "../../ui/Button";
import { Meter } from "../../ui/Meter";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { useErrorToast } from "../../ui/useErrorToast";
import {
  buyItem,
  equipItem,
  invalidateRewards,
  rewardsCatalogOptions,
  rewardsStateOptions,
  type Display,
  type RewardsState,
} from "../market/api";
import { PRACTICE_FROM } from "../market/paths";
import {
  RewardsOffNotice,
  MarketBar,
  ToMarket,
  useMarketSession,
} from "../market/session";
import { shownWords } from "../market/units";
import { AvatarFigure, type Cheer } from "./AvatarFigure";
import { ItemThumb } from "./ItemThumb";
import {
  DEFAULT_STUDIO_SLOT,
  isStudioSlot,
  studioPath,
  studioSlots,
} from "./model";
import styles from "./Studio.module.css";

const THUMB = 80;

type Price = { price: number; starter: boolean };
type Tile = { key: string; items: RewardItem[] };

/** A slot's items as tiles: one per item, or one per colour group. */
function tilesFor(slot: Slot, prices: ReadonlyMap<string, Price>): Tile[] {
  const tiles: Tile[] = [];
  const groups = new Map<string, Tile>();
  for (const item of catalog) {
    if (item.slot !== slot || !prices.has(item.id)) continue;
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

/**
 * The avatar studio (`/learners/<learner>/studio/<slot>`, docs/avatar.md):
 * the learner's avatar on a stage, a tab for each slot, and the items. Any
 * item can be tried on for free; buying and wearing happen while the market
 * is open, and the server decides each one (the price in seconds, the bank,
 * what is owned). Time here spends the bank at the studio's rate. The app
 * bar's way back to practice ("Earn more", `MarketBar`) returns there, the
 * learner's place kept.
 */
export function StudioScreen() {
  const params = useParams({ strict: false }) as {
    learnerId: string;
    slot?: string;
  };
  const learnerId = params.learnerId;
  const slot = isStudioSlot(params.slot) ? params.slot : DEFAULT_STUDIO_SLOT;
  const session = useSession();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  // The loader brought the state and the prices, and found rewards on.
  const view = useMarketSession(learnerId, "studio");
  const { on, practice } = view;
  const marketOpen = !!view.open;
  const prices = useQuery(rewardsCatalogOptions(session, learnerId)).data;
  const owned = useMemo(() => new Set(on?.inventory ?? []), [on?.inventory]);
  const worn = useMemo(
    () => resolveOutfit(on?.equipped ?? {}, owned),
    [on?.equipped, owned],
  );
  // What the learner is trying on, slot by slot: free, and only here.
  const [trying, setTrying] = useState<Partial<Record<Slot, string>>>({});
  const shown = useMemo(() => {
    let outfit: Outfit = worn;
    for (const [s, id] of Object.entries(trying) as [Slot, string][]) {
      const item = catalogItem(id);
      if (item) outfit = withItem(outfit, s, item);
    }
    return outfit;
  }, [worn, trying]);
  const changed = outfitKey(shown) !== outfitKey(worn);
  const [cheer, setCheer] = useState<Cheer>({ id: 0, cue: { kind: "try" } });
  // The avatar reacts to what changed: a try-on, wearing, a purchase
  // (bigger), and how rare the item is (docs/avatar.md, "Motion").
  const celebrate = (kind: "try" | "wear" | "buy", item: RewardItem) => {
    studioSound(kind, item.slot, item.rarity);
    setCheer((before) => ({
      id: before.id + 1,
      cue: { kind, slot: item.slot, rarity: item.rarity, shape: item.art.shape },
    }));
  };
  // The item just bought: wearing it next is the purchase's moment.
  const purchased = useRef<string | null>(null);

  const priceOf = useMemo(
    () =>
      new Map<string, Price>(
        (prices?.items ?? []).map((item) => [
          item.id,
          { price: item.price, starter: item.starter },
        ]),
      ),
    [prices],
  );
  const tiles = useMemo(() => tilesFor(slot, priceOf), [slot, priceOf]);
  const selected = shown[slot] ?? null;

  const setState = (update: (before: RewardsState) => RewardsState) =>
    queryClient.setQueryData(
      rewardsStateOptions(session, learnerId).queryKey,
      (before: RewardsState | undefined) => (before ? update(before) : before),
    );
  const worePut = (equipped: Record<string, string>) => {
    setState((before) => (before.enabled ? { ...before, equipped } : before));
    setTrying((before) => {
      const next = { ...before };
      delete next[slot];
      return next;
    });
    void invalidateRewards(queryClient, session, learnerId);
  };
  const wear = useMutation({
    mutationFn: (item: RewardItem | null) =>
      equipItem(session, learnerId, {
        slot: item?.slot ?? slot,
        itemId: item?.id ?? null,
      }),
    onSuccess: ({ equipped }, item) => {
      worePut(equipped);
      if (item) celebrate(purchased.current === item.id ? "buy" : "wear", item);
      purchased.current = null;
    },
    onError: (error) => errors.report(error, "put that on"),
  });
  // One request id per item until it's bought: a retry is the same purchase.
  const requests = useRef(new Map<string, string>());
  // Buying and wearing are two steps, each with its own outcome: a
  // purchase that went through stays bought even if putting it on fails.
  const buy = useMutation({
    mutationFn: async (item: RewardItem) => {
      let requestId = requests.current.get(item.id);
      if (!requestId) {
        requestId = crypto.randomUUID();
        requests.current.set(item.id, requestId);
      }
      return buyItem(session, learnerId, { requestId, itemId: item.id });
    },
    onSuccess: (bought, item) => {
      requests.current.delete(item.id);
      purchased.current = item.id;
      setState((before) =>
        before.enabled
          ? {
              ...before,
              balance: bought.balance,
              inventory: before.inventory.includes(item.id)
                ? before.inventory
                : [...before.inventory, item.id],
            }
          : before,
      );
      wear.mutate(item);
    },
    onError: (error) => {
      errors.report(error, "buy that");
      void invalidateRewards(queryClient, session, learnerId);
    },
  });
  const busy = wear.isPending || buy.isPending;

  if (!on)
    return (
      <Page width="wide" className={styles.studio}>
        <PageHeader title="Studio" />
        <RewardsOffNotice practice={practice} />
      </Page>
    );
  const tryOn = (item: RewardItem) => {
    setTrying((before) => ({ ...before, [slot]: item.id }));
    celebrate("try", item);
  };
  const reset = () => setTrying({});
  const label = (s: string) =>
    studioSlots.find(([id]) => id === s)?.[1] ?? s;

  return (
    <Page width="wide" className={styles.studio}>
      <PageHeader
        title="Studio"
        subtitle={shownWords(view.left?.bank ?? on.balance, on.display)}
        actions={<ToMarket view={view} />}
      />
      <MarketBar view={view} />
      {/* Phones: the stage, the chosen item and the kinds stay pinned under
          the app's bar while only the shelf scrolls. Wider: the stage holds
          one side at full height, the shelf the other. Studio.module.css. */}
      <div className={styles.layout}>
        <div className={styles.dock}>
          <div className={styles.stageBox}>
            <div className={styles.stage} data-studio-stage>
              <AvatarFigure
                outfit={shown}
                kind="studio"
                label={changed ? "Your avatar, trying something on" : "Your avatar"}
                cheer={cheer}
                turnable
                onSound={reactionSound}
                className={styles.figure}
              />
              {changed && (
                <Button variant="secondary" className={styles.reset} onClick={reset}>
                  Undo try-on
                </Button>
              )}
              <Colours
                item={selected}
                tile={tiles.find((tile) => tile.items.some((i) => i.id === selected?.id))}
                onPick={tryOn}
              />
            </div>
            <Action
              slot={slot}
              item={selected}
              worn={worn[slot] ?? null}
              price={selected ? priceOf.get(selected.id) : undefined}
              owned={owned}
              balance={on.balance}
              display={on.display}
              marketOpen={marketOpen}
              busy={busy}
              onWear={(item) => {
                if (!busy) wear.mutate(item);
              }}
              onBuy={(item) => {
                if (!busy) buy.mutate(item);
              }}
            />
          </div>
          <SlotTabs learnerId={learnerId} slot={slot} practice={practice} />
        </div>
        <ul className={styles.items} aria-label={label(slot)}>
          {tiles.map((tile) => {
            const item =
              tile.items.find((i) => i.id === selected?.id) ??
              tile.items.find((i) => i.id === worn[slot]?.id) ??
              tile.items.find((i) => owned.has(i.id)) ??
              tile.items[0]!;
            const isOn = tile.items.some((i) => i.id === selected?.id);
            const price = priceOf.get(item.id);
            const mine = tile.items.some((i) => i.id === worn[slot]?.id);
            const yours = tile.items.some((i) => wearable(i, owned));
            return (
              <li key={tile.key}>
                <button
                  type="button"
                  className={styles.item}
                  aria-pressed={isOn}
                  onClick={() => tryOn(item)}
                >
                  <ItemThumb item={item} skin={shown.skin} size={THUMB} />
                  <span className={styles.itemName}>{item.name}</span>
                  <span className={styles.itemNote}>
                    {mine
                      ? "Wearing"
                      : yours
                        ? "Yours"
                        : price
                          ? shownWords(price.price, on.display)
                          : " "}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {errors.toast}
    </Page>
  );
}

/**
 * The kinds of items: one row that scrolls sideways on a phone, the chosen
 * kind kept in view; wrapped rows beside the shelf on a wider screen.
 */
function SlotTabs({
  learnerId,
  slot,
  practice,
}: {
  learnerId: string;
  slot: Slot;
  practice: string;
}) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const current = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    // Sideways only: the page itself never scrolls for this.
    const left = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "instant" });
  }, [slot]);
  return (
    <nav ref={row} className={styles.slots} aria-label="Kinds of items">
      {studioSlots.map(([id, name]) => (
        <Link
          key={id}
          to={studioPath(learnerId, id) as never}
          state={{ [PRACTICE_FROM]: practice } as never}
          className={styles.slot}
          aria-current={id === slot ? "page" : undefined}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The shown item's colours, a rail along the stage's edge: over the
 * stage, so a group of any size moves nothing.
 */
function Colours({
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
          <span className={styles.swatchColor} style={{ background: option.art.colors.main }} />
        </button>
      ))}
    </div>
  );
}

/**
 * What the shown item can do now, in one row: its name, then one step
 * that will work. Wear it, buy it, or how much more it takes. One height
 * for every state and a fixed place for the step, so nothing moves.
 */
function Action({
  slot,
  item,
  worn,
  price,
  owned,
  balance,
  display,
  marketOpen,
  busy,
  onWear,
  onBuy,
}: {
  slot: Slot;
  item: RewardItem | null;
  worn: RewardItem | null;
  price: Price | undefined;
  owned: ReadonlySet<string>;
  balance: number;
  display: Display;
  marketOpen: boolean;
  busy: boolean;
  onWear: (item: RewardItem | null) => void;
  onBuy: (item: RewardItem) => void;
}) {
  let step;
  if (!item)
    step = <p className={styles.note}>Pick one to try on</p>;
  // No visit: the market's overlay says so over the studio, so the step
  // holds its one empty line, and opening the market moves nothing.
  else if (!marketOpen) step = <p className={styles.note}> </p>;
  else if (worn?.id === item.id)
    step = isRequired(slot) ? (
      <p className={styles.note}>Wearing now</p>
    ) : (
      <Button variant="secondary" aria-busy={busy || undefined} onClick={() => onWear(null)}>
        Take it off
      </Button>
    );
  else if (wearable(item, owned))
    step = (
      <Button variant="primary" aria-busy={busy || undefined} onClick={() => onWear(item)}>
        Wear it
      </Button>
    );
  else if (price && price.price <= balance)
    step = (
      <Button variant="primary" aria-busy={busy || undefined} onClick={() => onBuy(item)}>
        Buy for {shownWords(price.price, display)}
      </Button>
    );
  else if (price)
    step = (
      <div className={styles.saving}>
        <p>{shownWords(price.price - balance, display)} to go</p>
        <Meter value={balance} max={price.price} label="Toward this item" bare />
      </div>
    );
  else step = <p className={styles.note}> </p>;
  return (
    <div className={styles.action} data-studio-action>
      <p className={styles.actionName}>
        {item ? item.name : "\u00a0"}
        {/* Always a second line, so the name sits in one place. */}
        <span className={styles.variant}>{item?.variant ?? "\u00a0"}</span>
      </p>
      <div className={styles.step}>{step}</div>
    </div>
  );
}
