// @vitest-environment jsdom
/** The React shell renders: routes, house parts, and the profile screen. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../src/ui/App.jsx";

// jsdom does not implement scrolling; the shell scrolls to top on mount.
window.scrollTo = (() => {}) as typeof window.scrollTo;

afterEach(cleanup);

describe("host-web shell", () => {
  it("serves the profile screen at / for a fresh device", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText("Who is learning?")).toBeTruthy();
    expect(screen.getByText("Build my plan")).toBeTruthy();
  });

  it("keeps the sensitive-data copy on the add-language flow", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Add a language you know"));
    expect(screen.getByText(/Heritage background is sensitive/)).toBeTruthy();
  });

  it("redirects an unknown URL home", () => {
    render(
      <MemoryRouter initialEntries={["/nowhere"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText("Who is learning?")).toBeTruthy();
  });
});
