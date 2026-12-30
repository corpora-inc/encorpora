import { useMemo, useState } from "react";
import { catalogItem, type RewardItem, type Slot } from "../../../rewards/catalog";
import {
  outfitIds,
  resolveOutfit,
  withItem,
  type Outfit,
} from "../../../rewards/outfit";
import { AVATAR_MAKER } from "../../../public-arcade/contracts";
import { AvatarFigure, type Cheer } from "../avatar/AvatarFigure";
import { studioSlots, type StudioSlot } from "../avatar/model";
import { reactionSound, studioSound } from "../avatar/sound";
import { Colours, Shelf, tilesFor } from "../avatar/StudioParts";
import studio from "../avatar/Studio.module.css";
import { CloseGlyph } from "../games/chrome";
import game from "../games/Game.module.css";
import { Button } from "../../ui/Button";
import { Ask } from "./Ask";
import { keepLook, keptLook } from "./kept";
import styles from "./PublicArcade.module.css";

/**
 * The avatar maker, signed out (docs/public-arcade.md): the studio's stage,
 * shelf and colours (features/avatar), with every piece there to try and
 * nothing to buy. The avatar stays in this browser as it is made; "Keep it"
 * says so, and is where an account is asked for.
 */
export function AvatarMaker({
  earns,
  onClose,
}: {
  earns: boolean;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<StudioSlot>("hair");
  // Ownership is a learner's: here anything may go on.
  const [outfit, setOutfit] = useState<Outfit>(() =>
    resolveOutfit(keptLook(), null),
  );
  const [cheer, setCheer] = useState<Cheer>({ id: 0, cue: { kind: "try" } });
  const [asking, setAsking] = useState(false);
  // The maker itself, for the ask to open in (Ask.tsx).
  const [maker, setMaker] = useState<HTMLDivElement | null>(null);
  const tiles = useMemo(() => tilesFor(slot, () => true), [slot]);
  const selected = outfit[slot] ?? null;
  const label = studioSlots.find(([id]) => id === slot)![1];

  const wear = (next: Outfit) => {
    setOutfit(next);
    keepLook(outfitIds(next));
  };
  const celebrate = (kind: "try" | "buy", item: RewardItem) => {
    studioSound(kind, item.slot, item.rarity);
    setCheer((before) => ({
      id: before.id + 1,
      cue: { kind, slot: item.slot, rarity: item.rarity, shape: item.art.shape },
    }));
  };
  const tryOn = (item: RewardItem) => {
    wear(withItem(outfit, slot as Slot, item));
    celebrate("try", item);
  };
  return (
    <div ref={setMaker} className={game.game} data-avatar-maker>
      <div className={game.screen} inert={asking}>
        <div className={game.bar} role="group" aria-label="Avatar maker">
          <strong className={styles.name}>Avatar maker</strong>
          <div className={game.controls}>
            <button
              type="button"
              className={game.control}
              aria-label="Close"
              data-game-close
              onClick={onClose}
            >
              <CloseGlyph />
            </button>
          </div>
        </div>
        <div className={game.stage}>
          <div className={styles.maker}>
            <div className={`${studio.layout} ${styles.makerLayout}`}>
              <div className={studio.dock}>
                <div className={studio.stageBox}>
                  <div className={studio.stage} data-studio-stage>
                    <AvatarFigure
                      outfit={outfit}
                      kind="studio"
                      label="Your avatar"
                      cheer={cheer}
                      turnable
                      onSound={reactionSound}
                      className={studio.figure}
                    />
                    <Colours
                      item={selected}
                      tile={tiles.find((tile) =>
                        tile.items.some((i) => i.id === selected?.id),
                      )}
                      onPick={tryOn}
                    />
                  </div>
                  <div className={studio.action}>
                    <p className={studio.actionName}>
                      {selected ? selected.name : " "}
                      <span className={studio.variant}>
                        {selected?.variant ?? " "}
                      </span>
                    </p>
                    <div className={studio.step}>
                      <Button
                        variant="primary"
                        data-keep-avatar
                        onClick={() => {
                          if (selected) celebrate("buy", selected);
                          setAsking(true);
                        }}
                      >
                        Keep it
                      </Button>
                    </div>
                  </div>
                </div>
                <div className={studio.slots} role="group" aria-label="Kinds of items">
                  {studioSlots.map(([id, name]) => (
                    <button
                      key={id}
                      type="button"
                      className={`${studio.slot} ${styles.slot}`}
                      aria-pressed={id === slot}
                      onClick={() => setSlot(id)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <Shelf
                label={label}
                tiles={tiles}
                selected={selected}
                skin={outfit.skin}
                onPick={tryOn}
              />
            </div>
          </div>
        </div>
      </div>
      {asking && (
        <Ask
          page={AVATAR_MAKER}
          kind="avatar"
          title="Your avatar is kept in this browser"
          earns={earns ? "right answers in math earn these pieces to keep" : null}
          on="Keep styling"
          onOn={() => setAsking(false)}
          within={maker}
        />
      )}
    </div>
  );
}
