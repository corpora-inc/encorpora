import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FinalField } from "../grade-parts";

const mutate = vi.fn();
const onError = vi.fn();
vi.mock("../teacher-api", () => ({
  useSaveFinal: () => ({ mutate }),
  failureMessage: String,
}));
vi.mock("../../../../lib/session", () => ({ useSession: () => null }));
beforeEach(() => mutate.mockClear());
afterEach(cleanup);

const field = () => {
  render(
    <FinalField
      place={{ org: "o", class: "c" }}
      student={{ id: "s", name: "Amara Osei", first: "Amara" }}
      term="t"
      final="A"
      editable
      onError={onError}
      onSaved={() => {}}
    />,
  );
  return screen.getByLabelText("Final grade for Amara Osei");
};

test("the same grade typed again is saved: it is the teacher's own now", () => {
  const input = field();
  fireEvent.focus(input);
  // An A typed over the A: input, with no change of value.
  fireEvent.input(input);
  fireEvent.blur(input);
  expect(mutate.mock.calls[0]?.[0]).toEqual({
    student: "s",
    term: "t",
    value: "A",
  });
});
const answer = (index: number, how: "onSuccess" | "onError") =>
  act(() => mutate.mock.calls[index]![1][how](new Error("offline")));
test("the same grade typed again that didn't save is tried again on leaving the field, until it is saved", () => {
  const input = field();
  const pass = () => {
    fireEvent.focus(input);
    fireEvent.blur(input);
  };
  fireEvent.focus(input);
  fireEvent.input(input);
  fireEvent.blur(input);
  // On its way: leaving again sends no second copy.
  pass();
  expect(mutate).toHaveBeenCalledTimes(1);
  answer(0, "onError");
  pass();
  expect(mutate).toHaveBeenCalledTimes(2);
  expect(mutate.mock.calls[1]![0].value).toBe("A");
  answer(1, "onSuccess");
  // The message about the failure goes with it.
  expect(onError).toHaveBeenLastCalledWith("");
  pass();
  expect(mutate).toHaveBeenCalledTimes(2);
});
test("Escape after a failure takes the grade back: nothing is tried again", () => {
  const input = field();
  fireEvent.focus(input);
  fireEvent.input(input);
  fireEvent.blur(input);
  answer(0, "onError");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.blur(input);
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(input.getAttribute("aria-invalid")).toBeNull();
});
test("passing through the field, or Escape, saves nothing", () => {
  const input = field();
  fireEvent.focus(input);
  fireEvent.blur(input);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "B" } });
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.blur(input);
  expect(mutate).not.toHaveBeenCalled();
});
