import type { Page } from "playwright";
/** Geometry checks allow vertical scrolling, but do not excuse clipped text. */
export async function probePracticeLayout(page: Page) {
  return page.evaluate(() => {
    const issues: {
      kind: string;
      selector: string;
      text: string;
      detail: string;
    }[] = [];
    const visible = (e: Element) =>
      e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
    const add = (kind: string, e: Element, detail: string) =>
      issues.push({
        kind,
        selector:
          e.tagName.toLowerCase() +
          "." +
          String(e.getAttribute("class") ?? "")
            .split(/\s+/)
            .join("."),
        text: (e.textContent ?? "").slice(0, 180),
        detail,
      });
    if (document.documentElement.scrollWidth > innerWidth + 2)
      add(
        "document-overflow",
        document.documentElement,
        `${document.documentElement.scrollWidth}>${innerWidth}`,
      );
    for (const stage of document.querySelectorAll<HTMLElement>(
      ".problem-stage, .answer-editor",
    )) {
      if (document.querySelector("dialog[open]")) continue;
      const saved = stage.scrollTop;
      stage.scrollTop = 0;
      const box = stage.getBoundingClientRect();
      const top = box.top + stage.clientTop;
      const bottom = top + stage.scrollHeight;
      const left = box.left + stage.clientLeft;
      const right = left + stage.clientWidth;
      if (
        stage.matches(".problem-stage") &&
        innerWidth >= 768 &&
        stage.scrollHeight > stage.clientHeight + 1
      )
        add(
          "whole-problem-requires-scroll",
          stage,
          `${stage.scrollHeight}>${stage.clientHeight}; tablet/desktop whole-problem fit expected`,
        );
      const content = stage.matches(".answer-editor")
        ? stage
        : stage.querySelector(".problem-content");
      const parts = [
        stage.querySelector(".question"),
        ...(content?.children ?? []),
        ...(content?.querySelectorAll("svg:not(svg svg), table, img, canvas") ??
          []),
      ];
      for (const part of new Set(parts)) {
        if (!part) continue;
        const b = part.getBoundingClientRect();
        if (b.width < 2 || b.height < 2) continue;
        if (b.top < top - 2 || b.bottom > bottom + 2)
          add(
            "outside-stage-scroll-range",
            part,
            `${b.top - top}..${b.bottom - top} outside0..${stage.scrollHeight}`,
          );
        if (b.left < left - 2 || b.right > right + 2)
          add(
            "outside-stage-width",
            part,
            `${b.left - left}..${b.right - left} outside0..${stage.clientWidth}`,
          );
      }
      stage.scrollTop = saved;
    }
    for (const e of document.querySelectorAll(
      ".choice-option, #problem-prompt, .answer-prompt-summary, .feedback li, .feedback .feedback-answer, .problem-content svg, .problem-content table, .problem-content img, .problem-content canvas, .answer-editor svg, .answer-editor table",
    )) {
      if (!visible(e)) continue;
      const box = e.getBoundingClientRect();
      // An intentional scroll container can reveal content. A hidden/clip
      // ancestor cannot; measure that separately from document overflow.
      let scrollX = false,
        scrollY = false;
      for (
        let parent = e.parentElement;
        parent;
        parent = parent.parentElement
      ) {
        const style = getComputedStyle(parent);
        const bounds = parent.getBoundingClientRect();
        if (
          !scrollX &&
          /^(hidden|clip)$/.test(style.overflowX) &&
          (box.left < bounds.left - 2 || box.right > bounds.right + 2)
        )
          add(
            "ancestor-horizontal-clipping",
            e,
            parent.getAttribute("class") ?? parent.tagName,
          );
        if (
          !scrollY &&
          /^(hidden|clip)$/.test(style.overflowY) &&
          (box.top < bounds.top - 2 || box.bottom > bounds.bottom + 2)
        )
          add(
            "ancestor-vertical-clipping",
            e,
            parent.getAttribute("class") ?? parent.tagName,
          );
        scrollX ||= /^(auto|scroll)$/.test(style.overflowX);
        scrollY ||= /^(auto|scroll)$/.test(style.overflowY);
        if (parent instanceof HTMLDialogElement && parent.open) break;
      }
      if (e.scrollWidth > e.clientWidth + 2)
        add("content-overflow", e, `${e.scrollWidth}>${e.clientWidth}`);
      const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement!;
        if (
          !node.textContent?.trim() ||
          parent.closest(".katex-mathml, [aria-hidden=true]")
        )
          continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (
            r.width &&
            (r.left < box.left - 2 ||
              r.right > box.right + 2 ||
              r.top < box.top - 2 ||
              r.bottom > box.bottom + 2)
          ) {
            add(
              "text-outside-card",
              e,
              `${node.textContent?.slice(0, 60)} outside parent`,
            );
            break;
          }
        }
      }
      for (const math of e.querySelectorAll(".katex-html")) {
        const r = math.getBoundingClientRect();
        if (
          r.left < box.left - 2 ||
          r.right > box.right + 2 ||
          r.top < box.top - 2 ||
          r.bottom > box.bottom + 2
        )
          add("math-outside-card", e, `${r.width.toFixed(1)}px math`);
      }
    }
    for (const svg of document.querySelectorAll("svg")) {
      if (!visible(svg)) continue;
      const bounds = svg.getBoundingClientRect();
      for (const label of svg.querySelectorAll("text")) {
        const r = label.getBoundingClientRect();
        if (
          r.width &&
          (r.left < bounds.left - 2 ||
            r.right > bounds.right + 2 ||
            r.top < bounds.top - 2 ||
            r.bottom > bounds.bottom + 2)
        )
          add(
            "svg-label-outside",
            label,
            `outside ${bounds.width.toFixed(0)}x${bounds.height.toFixed(0)} SVG`,
          );
      }
    }
    return issues;
  });
}

/**
 * A choice among the figure's own lettered parts ("Prism A" … "Prism F"):
 * the learner chooses by looking, so nothing they choose by may be hidden.
 *
 * On the page: every item drawn in the figure (its whole SVG, a superset of
 * the lettered items) lies inside the problem stage as first shown, with no
 * scrolling; every option and Check lie inside the window and the option
 * list does not scroll; and no figure label renders below 12 px.
 * In the answer sheet (only where the page cannot hold both at that size):
 * the sheet shows the figure whole above its options as it opens, or, where
 * the sheet itself is shorter than the figure at 12 px labels (a phone on
 * its side), the figure at that floor, first in the sheet.
 */
export async function probeFigureLetters(page: Page) {
  return page.evaluate(() => {
    const issues: {
      kind: string;
      selector: string;
      text: string;
      detail: string;
    }[] = [];
    const add = (kind: string, detail: string, text = "") =>
      issues.push({ kind, selector: "figure-letters", text, detail });
    const inside = (
      r: DOMRect,
      b: { top: number; bottom: number; left: number; right: number },
    ) =>
      r.top >= b.top - 1 &&
      r.bottom <= b.bottom + 1 &&
      r.left >= b.left - 1 &&
      r.right <= b.right + 1;
    const fmt = (r: DOMRect) => `${Math.round(r.top)}..${Math.round(r.bottom)}`;
    const labelSizes = (svg: SVGSVGElement) => {
      const scale =
        svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return [...svg.querySelectorAll("text")].map((text) => ({
        text,
        size: parseFloat(getComputedStyle(text).fontSize) * scale,
      }));
    };
    const labelsLegible = (svg: SVGSVGElement) => {
      for (const { text, size } of labelSizes(svg))
        if (size < 11.9)
          add(
            "figure-label-too-small",
            `${size.toFixed(1)}px label`,
            text.textContent ?? "",
          );
    };
    const dialog = document.querySelector("dialog[open]");
    if (dialog) {
      const svg = dialog.querySelector<SVGSVGElement>(
        ".choice-model svg.scene-figure",
      );
      if (!svg) {
        add("referenced-figure-hidden", "the answer sheet shows no figure");
        return issues;
      }
      const scroller = (svg.closest(".multi-select-context-scroll") ??
        dialog) as HTMLElement;
      scroller.scrollTop = 0;
      const area = scroller.getBoundingClientRect();
      const view = {
        top: Math.max(0, area.top),
        bottom: Math.min(innerHeight, area.top + scroller.clientHeight),
        left: area.left,
        right: area.right,
      };
      const r = svg.getBoundingClientRect();
      const atFloor =
        Math.min(...labelSizes(svg).map((l) => l.size)) < 12.6 &&
        r.top <= view.top + 16;
      if (!inside(r, view) && !atFloor)
        add(
          "referenced-figure-hidden",
          `sheet figure ${fmt(r)} outside ${Math.round(view.top)}..${Math.round(view.bottom)}`,
        );
      labelsLegible(svg);
      return issues;
    }
    if (document.querySelector(".compact-answer-action")) return issues;
    const stage = document.querySelector<HTMLElement>(".problem-stage");
    const svg = stage?.querySelector<SVGSVGElement>("svg.scene-figure");
    if (!stage || !svg) {
      add("referenced-figure-hidden", "no figure in the problem stage");
      return issues;
    }
    stage.scrollTop = 0;
    const box = stage.getBoundingClientRect();
    const view = {
      top: box.top + stage.clientTop,
      bottom: box.top + stage.clientTop + stage.clientHeight,
      left: box.left,
      right: box.right,
    };
    const r = svg.getBoundingClientRect();
    if (!inside(r, view))
      add(
        "referenced-figure-hidden",
        `figure ${fmt(r)} outside the stage's ${Math.round(view.top)}..${Math.round(view.bottom)}`,
      );
    labelsLegible(svg);
    const win = { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
    for (const e of document.querySelectorAll(
      ".answer-dock .choice-option, .answer-dock .choice-submit",
    )) {
      const b = e.getBoundingClientRect();
      if (!inside(b, win))
        add(
          "referenced-options-hidden",
          `${fmt(b)} outside the window`,
          e.textContent ?? "",
        );
    }
    const list = document.querySelector<HTMLElement>(
      ".answer-dock .choice-options",
    );
    if (list && list.scrollHeight > list.clientHeight + 1)
      add(
        "referenced-options-hidden",
        `the option list scrolls (${list.scrollHeight}>${list.clientHeight})`,
      );
    return issues;
  });
}
