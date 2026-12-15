import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { FilmCards } from "../FilmCards";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/film">{children}</a>,
}));
afterEach(cleanup);

const film = (id: string, poster?: string) => ({
  templateId: id,
  title: `Film ${id}`,
  duration: 313,
  ...(poster ? { poster } : {}),
});
const posterOf = (root: HTMLElement) =>
  root.querySelector("[data-film-poster]")!.getAttribute("data-film-poster");

test("a film shows its own picture; its length is said once", () => {
  const { container } = render(
    <FilmCards films={[film("a", "https://cdn.test/a.webp")]} area={0} />,
  );
  expect(posterOf(container)).toBe("picture");
  expect(container.querySelector("img")!.src).toBe("https://cdn.test/a.webp");
  expect(container.textContent!.split("5:13")).toHaveLength(2);
});

test("a picture that doesn't load leaves the board, and is logged", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { container } = render(
    <FilmCards films={[film("a", "https://cdn.test/a.webp")]} area={0} />,
  );
  fireEvent.error(container.querySelector("img")!);
  expect(posterOf(container)).toBe("board");
  expect(container.querySelector("img")).toBeNull();
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

test("a film without a picture shows the board; several say their length on it", () => {
  const { container } = render(
    <FilmCards films={[film("a"), film("b")]} area={0} />,
  );
  expect(posterOf(container)).toBe("board");
  expect(container.querySelector("[data-single]")).toBeNull();
  expect(container.textContent!.split("5:13")).toHaveLength(3);
});
