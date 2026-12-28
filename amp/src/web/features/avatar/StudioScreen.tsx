import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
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
import { bankWords, shownWords } from "../market/units";
import { AvatarFigure, type Cheer } from "./AvatarFigure";
import { Colours, Shelf, tilesFor } from "./StudioParts";
import { broughtLook } from "../public-arcade/kept";
import {
  DEFAULT_STUDIO_SLOT,
  isStudioSlot,
  studioPath,
  studioSlots,
} from "./model";
import styles from "./Studio.module.css";

type Price = { price: number; starter: boolean };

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
  // What the learner is trying on, slot by slot: free, and only here. With
  // nothing worn yet, the avatar this browser made before the account.
  const [trying, setTrying] = useState<Partial<Record<Slot, string>>>(() =>
    Object.keys(on?.equipped ?? {}).length ? {} : broughtLook(),
  );
  const shown = useMemo(() => {
    let outfit: Outfit = worn;
    for (const [s, id] of Object.entries(trying) as [Slot, string][]) {
      const item = catalogItem(id);
      if (item?.slot === s) outfit = withItem(outfit, s, item);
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
      cue: {
        kind,
        slot: item.slot,
        rarity: item.rarity,
        shape: item.art.shape,
      },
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
  const tiles = useMemo(
    () => tilesFor(slot, (id) => priceOf.has(id)),
    [slot, priceOf],
  );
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
  const label = (s: string) => studioSlots.find(([id]) => id === s)?.[1] ?? s;

  return (
    <Page width="wide" className={styles.studio}>
      <PageHeader
        title="Studio"
        subtitle={bankWords(view.left?.bank ?? on.balance, on.display)}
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
                label={
                  changed ? "Your avatar, trying something on" : "Your avatar"
                }
                cheer={cheer}
                turnable
                onSound={reactionSound}
                className={styles.figure}
              />
              {changed && (
                <Button
                  variant="secondary"
                  className={styles.reset}
                  onClick={reset}
                >
                  Undo try-on
                </Button>
              )}
              <Colours
                item={selected}
                tile={tiles.find((tile) =>
                  tile.items.some((i) => i.id === selected?.id),
                )}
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
        <Shelf
          label={label(slot)}
          tiles={tiles}
          selected={selected}
          skin={shown.skin}
          face={(tile) =>
            tile.items.find((i) => i.id === worn[slot]?.id) ??
            tile.items.find((i) => owned.has(i.id))
          }
          note={(item, tile) => {
            const price = priceOf.get(item.id);
            return tile.items.some((i) => i.id === worn[slot]?.id)
              ? "Wearing"
              : tile.items.some((i) => wearable(i, owned))
                ? "Yours"
                : price
                  ? shownWords(price.price, on.display)
                  : "\u00a0";
          }}
          onPick={tryOn}
        />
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
    const left =
      current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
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
  if (!item) step = <p className={styles.note}>Pick one to try on</p>;
  // No visit: the market's overlay says so over the studio, so the step
  // holds its one empty line, and opening the market moves nothing.
  else if (!marketOpen) step = <p className={styles.note}> </p>;
  else if (worn?.id === item.id)
    step = isRequired(slot) ? (
      <p className={styles.note}>Wearing now</p>
    ) : (
      <Button
        variant="secondary"
        aria-busy={busy || undefined}
        onClick={() => onWear(null)}
      >
        Take it off
      </Button>
    );
  else if (wearable(item, owned))
    step = (
      <Button
        variant="primary"
        aria-busy={busy || undefined}
        onClick={() => onWear(item)}
      >
        Wear it
      </Button>
    );
  else if (price && price.price <= balance)
    step = (
      <Button
        variant="primary"
        aria-busy={busy || undefined}
        onClick={() => onBuy(item)}
      >
        Buy for {shownWords(price.price, display)}
      </Button>
    );
  else if (price)
    step = (
      <div className={styles.saving}>
        <p>{shownWords(price.price - balance, display)} to go</p>
        <Meter
          value={balance}
          max={price.price}
          label="Toward this item"
          bare
        />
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
