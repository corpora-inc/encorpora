import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deadlineOf, secondsLeft } from "../../../games/clock";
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
import { closeTo, previousEntry } from "../../lib/return-to";
import { Button, buttonClass } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Meter } from "../../ui/Meter";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { useErrorToast } from "../../ui/useErrorToast";
import {
  buyItem,
  clockOptions,
  equipItem,
  invalidateRewards,
  rewardsCatalogOptions,
  rewardsStateOptions,
  startVisit,
  type RewardsState,
} from "../games/api";
import { Gate } from "../games/ArcadeScreen";
import { Countdown, useNow } from "../games/clock-view";
import {
  arcadePath,
  carriedPractice,
  PRACTICE_FROM,
  practiceReturn,
} from "../games/model";
import { AvatarFigure, type Cheer } from "./AvatarFigure";
import { ItemThumb } from "./ItemThumb";
import {
  DEFAULT_STUDIO_SLOT,
  isStudioSlot,
  studioPath,
  studioSlots,
} from "./model";
import styles from "./Studio.module.css";

const points = (n: number) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;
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
 * item can be tried on for free; buying and wearing happen during a market
 * visit, and the server decides each one (the price, the balance, what is
 * owned). When the visit ends, the learner goes back to practice, their
 * place kept.
 */
export function StudioScreen() {
  const params = useParams({ strict: false }) as {
    learnerId: string;
    slot?: string;
  };
  const learnerId = params.learnerId;
  const slot = isStudioSlot(params.slot) ? params.slot : DEFAULT_STUDIO_SLOT;
  const router = useRouter();
  const session = useSession();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  // The loader brought all three, and found rewards on.
  const state = useQuery(rewardsStateOptions(session, learnerId)).data;
  const clock = useQuery(clockOptions(session, learnerId));
  const prices = useQuery(rewardsCatalogOptions(session, learnerId)).data;
  const now = useNow(true);
  const historyState = router.history.location.state;
  const practice =
    carriedPractice(historyState) ??
    practiceReturn(previousEntry(historyState), learnerId);

  const visit = clock.data?.visit ?? null;
  const visitLeft = visit
    ? secondsLeft(deadlineOf(visit.remainingSeconds, clock.dataUpdatedAt), now)
    : 0;
  const visitOpen = !!visit && visitLeft > 0;
  const expired = visit && visitLeft === 0 ? visit.id : null;
  const [closedVisit, setClosedVisit] = useState<string | null>(null);
  useEffect(() => {
    if (!expired) return;
    setClosedVisit(expired);
    void invalidateRewards(queryClient, session, learnerId);
  }, [expired, queryClient, session, learnerId]);

  // Back to practice: Back when practice opened the studio; after moving
  // between slots, practice replaces the studio instead of stepping back
  // through each slot.
  const leave = () => closeTo(router, practice, practice);
  const on = state?.enabled ? state : null;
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
  const [cheer, setCheer] = useState<Cheer>({ id: 0, size: "small" });
  const celebrate = (size: Cheer["size"]) =>
    setCheer((before) => ({ id: before.id + 1, size }));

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
  const open = useMutation({
    mutationFn: () => startVisit(session, learnerId),
    onSuccess: () => invalidateRewards(queryClient, session, learnerId),
    onError: (error) => errors.report(error, "open the market"),
  });
  const wear = useMutation({
    mutationFn: (item: RewardItem | null) =>
      equipItem(session, learnerId, { slot, itemId: item?.id ?? null }),
    onSuccess: ({ equipped }, item) => {
      worePut(equipped);
      if (item) celebrate("big");
    },
    onError: (error) => errors.report(error, "put that on"),
  });
  // One request id per item until it's bought: a retry is the same purchase.
  const requests = useRef(new Map<string, string>());
  const buy = useMutation({
    mutationFn: async (item: RewardItem) => {
      let requestId = requests.current.get(item.id);
      if (!requestId) {
        requestId = crypto.randomUUID();
        requests.current.set(item.id, requestId);
      }
      const bought = await buyItem(session, learnerId, {
        requestId,
        itemId: item.id,
      });
      requests.current.delete(item.id);
      setState((before) =>
        before.enabled
          ? {
              ...before,
              balance: bought.balance,
              inventory: [...before.inventory, item.id],
            }
          : before,
      );
      return equipItem(session, learnerId, { slot: item.slot, itemId: item.id });
    },
    onSuccess: ({ equipped }) => {
      worePut(equipped);
      celebrate("big");
    },
    onError: (error) => {
      errors.report(error, "buy that");
      void invalidateRewards(queryClient, session, learnerId);
    },
  });
  const busy = wear.isPending || buy.isPending;

  if (!on) return null;
  const tryOn = (item: RewardItem) => {
    setTrying((before) => ({ ...before, [slot]: item.id }));
    celebrate("small");
  };
  const reset = () => setTrying({});
  const label = (s: string) =>
    studioSlots.find(([id]) => id === s)?.[1] ?? s;

  return (
    <Page width="wide" className={styles.studio}>
      <PageHeader
        title="Studio"
        subtitle={points(on.balance)}
        actions={
          <Link
            to={arcadePath(learnerId) as never}
            state={{ [PRACTICE_FROM]: practice } as never}
            className={buttonClass("secondary")}
          >
            Arcade
          </Link>
        }
      />
      <section className={styles.status} aria-label="Market">
        {visitOpen ? (
          <div className={styles.statusRow}>
            <Countdown seconds={visitLeft} label="Market visit" />
          </div>
        ) : (
          <Gate
            state={on}
            practice={practice}
            opening={open.isPending}
            onOpen={() => open.mutate()}
          />
        )}
      </section>
      <div className={styles.layout}>
        <div className={styles.stageColumn}>
          <div className={styles.stage}>
            <AvatarFigure
              outfit={shown}
              kind="studio"
              label={changed ? "Your avatar, trying something on" : "Your avatar"}
              cheer={cheer}
              turnable
              className={styles.figure}
            />
            {changed && (
              <Button variant="secondary" className={styles.reset} onClick={reset}>
                Back to your look
              </Button>
            )}
          </div>
          <Action
            slot={slot}
            item={selected}
            worn={worn[slot] ?? null}
            price={selected ? priceOf.get(selected.id) : undefined}
            owned={owned}
            balance={on.balance}
            visitOpen={visitOpen}
            busy={busy}
            tile={tiles.find((tile) => tile.items.some((i) => i.id === selected?.id))}
            onPick={tryOn}
            onWear={(item) => wear.mutate(item)}
            onBuy={(item) => buy.mutate(item)}
          />
        </div>
        <div className={styles.panel}>
          <nav className={styles.slots} aria-label="Kinds of items">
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
                            ? points(price.price)
                            : " "}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <Dialog
        open={closedVisit !== null}
        onOpenChange={() => leave()}
        title="Time’s up"
      >
        <div className={styles.timeUp}>
          <p>This market visit is over. Practice is right where you left it.</p>
          <div className={styles.timeUpActions}>
            <Button variant="primary" onClick={() => leave()}>
              Return to practice
            </Button>
          </div>
        </div>
      </Dialog>
      {errors.toast}
    </Page>
  );
}

/**
 * What the shown item can do now: its colours, then one step that will
 * work. Wear it, buy it, or how many more points it takes. One height for
 * every state, so the stage above never moves.
 */
function Action({
  slot,
  item,
  worn,
  price,
  owned,
  balance,
  visitOpen,
  busy,
  tile,
  onPick,
  onWear,
  onBuy,
}: {
  slot: Slot;
  item: RewardItem | null;
  worn: RewardItem | null;
  price: Price | undefined;
  owned: ReadonlySet<string>;
  balance: number;
  visitOpen: boolean;
  busy: boolean;
  tile: Tile | undefined;
  onPick: (item: RewardItem) => void;
  onWear: (item: RewardItem | null) => void;
  onBuy: (item: RewardItem) => void;
}) {
  let step;
  if (!item)
    step = <p className={styles.note}>Choose something to try on.</p>;
  else if (!visitOpen)
    step = <p className={styles.note}>Wearing and buying open with a market visit.</p>;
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
        Buy for {points(price.price)}
      </Button>
    );
  else if (price)
    step = (
      <div className={styles.saving}>
        <p>{points(price.price - balance)} more to get this</p>
        <Meter value={balance} max={price.price} label="Points toward this item" bare />
      </div>
    );
  else step = <p className={styles.note}> </p>;
  const swatches = tile && tile.items.length > 1 ? tile.items : [];
  return (
    <div className={styles.action} data-studio-action>
      <div className={styles.actionHead}>
        <p className={styles.actionName}>
          {item ? item.name : " "}
          {item?.variant ? <span className={styles.variant}>{item.variant}</span> : null}
        </p>
      </div>
      {/* Always there, so the step below never moves; it scrolls sideways
          when a group has more colours than fit. */}
      <div className={styles.swatches} role="group" aria-label="Colours">
        {swatches.map((option) => (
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
      <div className={styles.step}>{step}</div>
    </div>
  );
}
