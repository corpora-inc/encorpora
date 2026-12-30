import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Select } from "../Select";
import { SelectField } from "../SelectField";
import { Sheet } from "../Sheet";
import { ListboxDisclosure } from "../Listbox";

beforeAll(() => {
  // jsdom lacks the layout observer the list's placement uses.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const STATES = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Georgia",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Dakota",
  "Ohio",
  "Texas",
  "Wyoming",
];

function Fixture({
  initial = "first",
  onChange,
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) {
  const [value, set] = useState(initial);
  return (
    <>
      <Select
        aria-label="Learner"
        value={value}
        onValueChange={(next) => {
          onChange?.(next);
          set(next);
        }}
      >
        <option value="">Choose a learner</option>
        <option value="first">Avery</option>
        <option value="second">Jordan</option>
        <option value="away" disabled>
          Casey (away)
        </option>
        <option value="third">Morgan</option>
        <option value="last" disabled>
          Riley (away)
        </option>
      </Select>
      <button type="button">After</button>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: /^Learner / });
const list = () => screen.queryByRole("listbox", { name: "Learner" });
const active = () => {
  const id = list()?.getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : undefined;
};

test("a button with a listbox popup, never a dialog or a scrim", async () => {
  const user = userEvent.setup();
  render(<Fixture />);
  const button = trigger();
  expect(button.getAttribute("aria-haspopup")).toBe("listbox");
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(button.textContent).toBe("Avery");
  await user.click(button);
  const options = screen.getAllByRole("option");
  expect(list()).toBeTruthy();
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(button.getAttribute("aria-controls")).toBe(list()!.id);
  expect(options.map((option) => option.textContent)).toEqual([
    "Choose a learner",
    "Avery",
    "Jordan",
    "Casey (away)",
    "Morgan",
    "Riley (away)",
  ]);
  expect(
    screen.getByRole("option", { name: "Avery" }).getAttribute("aria-selected"),
  ).toBe("true");
  expect(
    screen
      .getByRole("option", { name: "Casey (away)" })
      .getAttribute("aria-disabled"),
  ).toBe("true");
  // A list anchored to its button: nothing modal, nothing dimmed.
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("[data-scrim]")).toBeNull();
  // Focus is on the list, on the chosen row.
  expect(document.activeElement).toBe(list());
  expect(active()).toBe("Avery");
});

test("keys: arrows skip what is not available, Enter chooses and returns focus", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Fixture onChange={onChange} />);
  trigger().focus();
  await user.keyboard("{ArrowDown}");
  expect(list()).toBeTruthy();
  expect(document.activeElement).toBe(list());
  expect(active()).toBe("Avery");
  await user.keyboard("{ArrowDown}{ArrowDown}");
  // Casey is away: the walk steps over her.
  expect(active()).toBe("Morgan");
  await user.keyboard("{ArrowDown}");
  // Riley, the last, is away too: Morgan stays.
  expect(active()).toBe("Morgan");
  await user.keyboard("{ArrowUp}");
  expect(active()).toBe("Jordan");
  await user.keyboard("{Enter}");
  await waitFor(() => expect(list()).toBeNull());
  expect(onChange).toHaveBeenCalledWith("second");
  expect(trigger().getAttribute("data-value")).toBe("second");
  expect(trigger().textContent).toBe("Jordan");
  expect(document.activeElement).toBe(trigger());
});

test("Home and End go to the first and last available, Space chooses", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Fixture onChange={onChange} />);
  await user.click(trigger());
  await user.keyboard("{End}");
  expect(active()).toBe("Morgan");
  await user.keyboard("{Home}");
  expect(active()).toBe("Choose a learner");
  await user.keyboard("{ArrowDown}{ArrowDown}");
  await user.keyboard(" ");
  await waitFor(() => expect(list()).toBeNull());
  expect(onChange).toHaveBeenCalledWith("second");
  expect(document.activeElement).toBe(trigger());
});

test("Escape closes without a change and returns focus to the button", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Fixture onChange={onChange} />);
  await user.click(trigger());
  await user.keyboard("{ArrowDown}{Escape}");
  await waitFor(() => expect(list()).toBeNull());
  expect(onChange).not.toHaveBeenCalled();
  expect(trigger().getAttribute("data-value")).toBe("first");
  expect(document.activeElement).toBe(trigger());
});

test("choosing the current choice again changes nothing; a disabled one is never chosen", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Fixture onChange={onChange} />);
  await user.click(trigger());
  await user.click(screen.getByRole("option", { name: "Casey (away)" }));
  // Still open, nothing chosen.
  expect(list()).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
  await user.click(screen.getByRole("option", { name: "Avery" }));
  await waitFor(() => expect(list()).toBeNull());
  expect(onChange).not.toHaveBeenCalled();
  await user.click(trigger());
  await user.click(screen.getByRole("option", { name: "Morgan" }));
  await waitFor(() => expect(list()).toBeNull());
  expect(onChange).toHaveBeenCalledExactlyOnceWith("third");
});

test("a long list: every choice, type-ahead by first letters, the empty choice hidden", async () => {
  const user = userEvent.setup();
  function States() {
    const [value, set] = useState("Georgia");
    return (
      <SelectField label="State" value={value} onValueChange={set} hideEmpty>
        <option value="">Choose a state</option>
        {STATES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </SelectField>
    );
  }
  render(<States />);
  // The visible label names the field.
  const button = screen.getByRole("button", { name: /^State / });
  expect(screen.getByLabelText("State")).toBe(button);
  await user.click(button);
  const listbox = screen.getByRole("listbox", { name: "State" });
  expect(screen.getAllByRole("option")).toHaveLength(STATES.length);
  // It scrolls within itself, not the page.
  expect(listbox.closest("[data-listbox-scroll]")).toBeTruthy();
  const current = () =>
    document.getElementById(listbox.getAttribute("aria-activedescendant")!)
      ?.textContent;
  await user.keyboard("n");
  expect(current()).toBe("Nebraska");
  // The same letter again: the next that starts with it.
  await user.keyboard("n");
  expect(current()).toBe("Nevada");
  // Letters typed together search as a word, spaces included.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
  await user.keyboard("new y");
  expect(current()).toBe("New York");
  await user.keyboard("{Enter}");
  await waitFor(() =>
    expect(screen.queryByRole("listbox", { name: "State" })).toBeNull(),
  );
  expect(button.textContent).toBe("New York");
});

test("a long list in groups: each group is named over its choices, and the keys pass through them all", async () => {
  const user = userEvent.setup();
  function Books() {
    const [value, set] = useState("");
    return (
      <SelectField label="Course" value={value} onValueChange={set}>
        <option value="">No current lesson</option>
        <optgroup label="Homeschool">
          <option value="k">Math K</option>
          <option value="1">Math 1</option>
        </optgroup>
        <optgroup label="School editions">
          <option value="c1">Course 1</option>
        </optgroup>
        <optgroup label="Out of print" disabled>
          <option value="old">Math 9</option>
        </optgroup>
      </SelectField>
    );
  }
  render(<Books />);
  const button = screen.getByRole("button", { name: /^Course / });
  await user.click(button);
  const listbox = screen.getByRole("listbox", { name: "Course" });
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
    "No current lesson",
    "Math K",
    "Math 1",
    "Course 1",
    "Math 9",
  ]);
  // A group that is off turns off its choices.
  expect(
    screen
      .getByRole("option", { name: "Math 9" })
      .getAttribute("aria-disabled"),
  ).toBe("true");
  const home = screen.getByRole("group", { name: "Homeschool" });
  expect(home.querySelectorAll('[role="option"]')).toHaveLength(2);
  expect(
    screen
      .getByRole("group", { name: "School editions" })
      .querySelector('[role="option"]')?.textContent,
  ).toBe("Course 1");
  // A group's name is not a choice: the keys go from choice to choice.
  await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
  expect(
    document.getElementById(listbox.getAttribute("aria-activedescendant")!)
      ?.textContent,
  ).toBe("Course 1");
  await user.keyboard("{Enter}");
  expect(button.textContent).toBe("Course 1");
});

test("a disabled select does not open", async () => {
  const user = userEvent.setup();
  render(
    <Select aria-label="Minutes" value="45" disabled>
      <option value="45">45 minutes</option>
    </Select>,
  );
  const button = screen.getByRole("button", { name: /^Minutes / });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  await user.click(button);
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("a value set from outside shows in the button", () => {
  const { rerender } = render(
    <Select aria-label="Minutes" value="30">
      <option value="30">30 minutes</option>
      <option value="45">45 minutes</option>
    </Select>,
  );
  expect(screen.getByRole("button", { name: /^Minutes / }).textContent).toBe(
    "30 minutes",
  );
  rerender(
    <Select aria-label="Minutes" value="45">
      <option value="30">30 minutes</option>
      <option value="45">45 minutes</option>
    </Select>,
  );
  expect(screen.getByRole("button", { name: /^Minutes / }).textContent).toBe(
    "45 minutes",
  );
});

test("inside a sheet: the list opens over it, and Escape closes only the list", async () => {
  const user = userEvent.setup();
  const onOpenChange = vi.fn();
  function InSheet() {
    const [value, set] = useState("first");
    return (
      <Sheet open onOpenChange={onOpenChange} title="Plan">
        <Select aria-label="Learner" value={value} onValueChange={set}>
          <option value="first">Avery</option>
          <option value="second">Jordan</option>
        </Select>
      </Sheet>
    );
  }
  render(<InSheet />);
  const sheet = screen.getByRole("dialog", { name: "Plan" });
  await user.click(trigger());
  // Portalled out of the sheet's scrolling body, so nothing clips it.
  expect(sheet.contains(list())).toBe(false);
  // The sheet's one scrim, and no second.
  expect(document.querySelectorAll("[data-scrim]")).toHaveLength(1);
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(list()).toBeNull());
  expect(trigger().getAttribute("data-value")).toBe("second");
  expect(document.activeElement).toBe(trigger());
  await user.click(trigger());
  await user.keyboard("{Escape}");
  await waitFor(() => expect(list()).toBeNull());
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Plan" })).toBeTruthy();
  expect(document.activeElement).toBe(trigger());
});

test("one popover at a time: opening the select closes another list", async () => {
  const user = userEvent.setup();
  function Two() {
    const [area, setArea] = useState<string | null>("number");
    const [value, set] = useState("first");
    return (
      <>
        <ListboxDisclosure
          label="Area"
          value={area}
          onChange={setArea}
          options={[
            { value: "number", label: "Number" },
            { value: "data", label: "Data" },
            { value: "geometry", label: "Geometry" },
            { value: "algebra", label: "Algebra" },
          ]}
        />
        <Select aria-label="Learner" value={value} onValueChange={set}>
          <option value="first">Avery</option>
          <option value="second">Jordan</option>
        </Select>
      </>
    );
  }
  render(<Two />);
  await user.click(screen.getByRole("button", { name: /^Area/ }));
  expect(screen.getByRole("listbox", { name: "Area" })).toBeTruthy();
  await user.click(trigger());
  expect(list()).toBeTruthy();
  expect(screen.queryByRole("listbox", { name: "Area" })).toBeNull();
});

test("a press outside closes it and leaves focus where it went", async () => {
  const user = userEvent.setup();
  render(<Fixture />);
  await user.click(trigger());
  expect(list()).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "After" }));
  await waitFor(() => expect(list()).toBeNull());
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "After" }),
  );
});
