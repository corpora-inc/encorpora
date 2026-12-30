import type { ComponentPropsWithRef } from "react";

/**
 * Every form in the app (`npm run lint:controls` fails on a raw `<form>`).
 *
 * It never shows the browser's validation bubble (`noValidate`). Submitting
 * checks every field's constraints first: each field that fails says why in
 * its own reserved line (ui/field-validation.ts), the first one takes focus,
 * and `onSubmit` runs only once all of them pass.
 *
 * Under an on-screen keyboard the field being typed in and the form's button
 * are both kept in what the keys leave, where both fit (ui/form-in-view.ts,
 * loaded when a field first takes the focus).
 */
export function Form({
  onSubmit,
  onFocus,
  ...props
}: ComponentPropsWithRef<"form">) {
  return (
    <form
      {...props}
      noValidate
      onFocus={(event) => {
        onFocus?.(event);
        // The layout now, before a keyboard: one that shortens the layout
        // itself is known by it.
        const { clientWidth, clientHeight } = document.documentElement;
        import("./form-in-view").then(
          (kept) => kept.keepFormsInView(clientWidth, clientHeight),
          (error: unknown) =>
            console.warn("Forms are not kept over the keyboard", error),
        );
      }}
      onSubmit={(event) => {
        // `checkValidity()` fires `invalid` at each failing field, which
        // shows its message and cancels the browser's bubble.
        if (!event.currentTarget.checkValidity()) {
          event.preventDefault();
          event.currentTarget
            .querySelector<HTMLElement>(
              "input:invalid, textarea:invalid, select:invalid",
            )
            ?.focus();
          return;
        }
        onSubmit?.(event);
      }}
    />
  );
}
