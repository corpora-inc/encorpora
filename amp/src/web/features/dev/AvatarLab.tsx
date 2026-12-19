import { useMemo, useState } from "react";
import { catalog, rarities, slots, type Rarity, type Slot } from "../../../rewards/catalog";
import { resolveOutfit, withItem, type Outfit } from "../../../rewards/outfit";
import { currentLook, looks, storeLook } from "../../../avatar/registry";
import { gestures } from "../../../avatar/motion/library";
import type { Cue } from "../../../avatar/motion/types";
import { AvatarFigure, type Cheer } from "../avatar/AvatarFigure";
import { Button } from "../../ui/Button";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { SelectField } from "../../ui/SelectField";
import { Switch } from "../../ui/Switch";
import { TextField } from "../../ui/TextField";
import styles from "./AvatarLab.module.css";

const kinds = ["try", "wear", "buy", "tap", "spin", "idle"] as const;

/**
 * Development only (`/dev/avatar`, router.tsx): every look side by side, in
 * the same outfit and moving the same way. Play any reaction by its id or a
 * seed, as a try-on, wearing or a purchase, at any rarity; step through the
 * slots item by item; turn reduced motion on to see it as those learners
 * do; choose the look the studio and the market draw on this device. Not in
 * a production build.
 */
export function AvatarLab() {
  const [outfit, setOutfit] = useState<Outfit>(() => resolveOutfit({}, null));
  const [slot, setSlot] = useState<Slot>("headwear");
  const [kind, setKind] = useState<Cue["kind"]>("try");
  const [rarity, setRarity] = useState<Rarity>("rare");
  const [gesture, setGesture] = useState("");
  const [seed, setSeed] = useState("");
  const [cheer, setCheer] = useState<Cheer>({ id: 0, cue: { kind: "try" } });
  const [reduced, setReduced] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const items = useMemo(() => catalog.filter((item) => item.slot === slot), [slot]);

  const cue = (extra: Partial<Cue> = {}): Cue => ({
    kind,
    slot: kind === "tap" || kind === "spin" || kind === "idle" ? undefined : slot,
    rarity,
    gesture: gesture || undefined,
    seed: seed ? Number(seed) : undefined,
    ...extra,
  });
  const play = (extra?: Partial<Cue>) => setCheer((before) => ({ id: before.id + 1, cue: cue(extra) }));
  /** The next (or previous) item in the slot, worn with its reaction. */
  const step = (by: 1 | -1) => {
    const at = items.findIndex((item) => item.id === outfit[slot]?.id);
    const item = items[(at + by + items.length) % items.length]!;
    setOutfit((before) => withItem(before, slot, item));
    setCheer((before) => ({
      id: before.id + 1,
      cue: { ...cue(), kind: kind === "tap" || kind === "spin" || kind === "idle" ? "try" : kind, slot, rarity: item.rarity, shape: item.art.shape },
    }));
  };

  return (
    <Page width="wide">
      <PageHeader title="Avatar lab" />
      <div className={styles.lab}>
        <div className={styles.looks}>
          {looks.map((look) => (
            <figure key={look.id} className={styles.look}>
              <AvatarFigure
                outfit={outfit}
                kind="studio"
                label={look.name}
                cheer={cheer}
                turnable
                look={look}
                reduced={reduced}
                seed={seed ? Number(seed) : 1}
                onSound={(sound) => setHeard((before) => [...before.slice(-5), sound])}
                className={styles.figure}
              />
              <figcaption>{look.name}</figcaption>
            </figure>
          ))}
        </div>
        <div className={styles.controls}>
          <SelectField label="Slot" value={slot} onValueChange={(value) => setSlot(value as Slot)} hideEmpty>
            {slots.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectField>
          <div className={styles.row}>
            <Button variant="secondary" onClick={() => step(-1)}>
              Previous item
            </Button>
            <Button variant="secondary" onClick={() => step(1)}>
              Next item
            </Button>
          </div>
          <SelectField label="As" value={kind} onValueChange={(value) => setKind(value as Cue["kind"])} hideEmpty>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </SelectField>
          <SelectField label="Rarity" value={rarity} onValueChange={(value) => setRarity(value as Rarity)} hideEmpty>
            {rarities.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectField>
          <SelectField label="Reaction" value={gesture} onValueChange={setGesture}>
            <option value="">Chosen</option>
            {gestures.map((g) => (
              <option key={g.id} value={g.id}>
                {`${g.id} · ${g.name}`}
              </option>
            ))}
          </SelectField>
          <TextField label="Seed" inputMode="numeric" value={seed} onChange={(event) => setSeed(event.target.value.replace(/\D/g, ""))} />
          <Button variant="primary" onClick={() => play()}>
            Play
          </Button>
          <Switch label="Reduced motion" checked={reduced} onChange={setReduced} />
          <SelectField
            label="Look in the app"
            value={currentLook.id}
            onValueChange={(value) => {
              // The studio and the market read it as the page loads.
              storeLook(value);
              location.reload();
            }}
            hideEmpty
          >
            {looks.map((look) => (
              <option key={look.id} value={look.id}>
                {look.name}
              </option>
            ))}
          </SelectField>
          <p className={styles.heard} aria-live="polite">
            {heard.join(" · ")}
          </p>
        </div>
      </div>
    </Page>
  );
}
