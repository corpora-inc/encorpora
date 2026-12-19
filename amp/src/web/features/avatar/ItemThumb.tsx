import { useEffect, useRef } from "react";
import { currentLook } from "../../../avatar/registry";
import type { RewardItem } from "../../../rewards/catalog";
import { loadEngine } from "./AvatarFigure";
import styles from "./Avatar.module.css";

/**
 * One item as its tile shows it: the look's flat drawing at once and, for a
 * look whose thumbnails are 3D, then the render from the shared renderer's
 * cache (drawn once per item, skin and size). Decorative: the tile's own
 * text names the item.
 */
export function ItemThumb({
  item,
  skin,
  size,
}: {
  item: RewardItem;
  skin: RewardItem;
  /** The thumbnail's side in CSS pixels. */
  size: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    let current = true;
    const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
    element.width = element.height = px;
    void currentLook
      .loadFlat()
      .then((flat) => {
        if (current && element.dataset.thumb !== "3d")
          flat.drawItem(context, item, skin, { width: px, height: px });
      })
      .catch((error) => console.error("An item's flat drawing failed", error));
    if (currentLook.thumbs === "flat")
      return () => {
        current = false;
      };
    loadEngine()
      .then((engine) => engine?.thumbnail(item, skin, px))
      .then((drawn) => {
        if (!current || !drawn) return;
        context.drawImage(drawn, 0, 0, px, px);
        element.dataset.thumb = "3d";
      })
      .catch((error) => console.error(`The item ${item.id} was not drawn`, error));
    return () => {
      current = false;
    };
  }, [item, skin, size]);
  return (
    <canvas
      ref={canvas}
      className={styles.thumb}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
