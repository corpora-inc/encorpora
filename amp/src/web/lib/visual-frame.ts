/**
 * Tells `place` where the part of the window on view is (its height, and how
 * far down it starts) now and whenever it changes: an on-screen keyboard
 * covers the foot of the page without resizing it. Pinching never changes
 * the answer. Returns the way to stop.
 */
export function watchVisualFrame(
  place: (height: number, top: number) => void,
): () => void {
  const viewport = window.visualViewport;
  const update = () => {
    // Pinching must remain available; do not shrink the layout to a zoomed visual viewport.
    const unzoomed = !viewport || viewport.scale <= 1.01;
    place(
      unzoomed ? (viewport?.height ?? innerHeight) : innerHeight,
      unzoomed ? (viewport?.offsetTop ?? 0) : 0,
    );
  };
  update();
  viewport?.addEventListener("resize", update);
  viewport?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  return () => {
    viewport?.removeEventListener("resize", update);
    viewport?.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}
