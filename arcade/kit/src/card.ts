// The card a game shows when it cannot start: opened outside a host, or the
// host never answered. Plain DOM and inline style, so it needs nothing the game
// failed to load. Its words are for whoever opened the page, not for a child
// mid-game: a child only reaches a game through a host.

export function renderCannotStart(root: HTMLElement): void {
  const doc = root.ownerDocument
  const card = doc.createElement("div")
  card.setAttribute("role", "alert")
  card.style.cssText = [
    "position:fixed",
    "inset:0",
    "display:grid",
    "place-items:center",
    "padding:24px",
    "font:500 18px/1.4 system-ui,sans-serif",
    "text-align:center",
    "color:CanvasText",
    "background:Canvas",
  ].join(";")
  const box = doc.createElement("div")
  box.style.cssText = "max-width:20rem"
  const title = doc.createElement("p")
  title.textContent = "This game can’t start here."
  title.style.cssText = "margin:0 0 8px;font-weight:700"
  const hint = doc.createElement("p")
  hint.textContent = "Open it from the arcade."
  hint.style.cssText = "margin:0;opacity:.75"
  box.append(title, hint)
  card.append(box)
  root.replaceChildren(card)
}
