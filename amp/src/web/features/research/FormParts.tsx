import type { ReactNode } from "react";
import { FieldControl } from "../../ui/field-control";
import { SelectField } from "../../ui/SelectField";
import styles from "./FormParts.module.css";

/** The study's public forms (the pilot list, the school application): a
 * labelled group of chips or segments, and a picker, each with its message
 * line reserved so a message moves nothing below it. */
export function Group({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.group} data-field-error={error ? "" : undefined}>
      <span className={styles.groupLabel} aria-hidden="true">
        {label}
      </span>
      {/* Its segments are a field's control, a field's height. */}
      <FieldControl.Provider value={true}>{children}</FieldControl.Provider>
      <span className={styles.groupError} role={error ? "alert" : undefined}>
        {error}
      </span>
    </div>
  );
}

/** A picker with its message line, like a text field's. */
export function Choice({
  label,
  value,
  onValueChange,
  error,
  children,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.group} data-field-error={error ? "" : undefined}>
      <SelectField
        label={label}
        value={value}
        onValueChange={onValueChange}
        hideEmpty
      >
        <option value="">Choose</option>
        {children}
      </SelectField>
      <span className={styles.groupError} role={error ? "alert" : undefined}>
        {error}
      </span>
    </div>
  );
}

/** A form's choices as segments, chips or options: value and label. */
export const options = <T extends string>(choices: Record<T, string>) =>
  (Object.keys(choices) as T[]).map((value) => ({
    value,
    label: choices[value],
  }));

/** A field's message line under a control that has none of its own (a long
 * text, a confirmation row), reserved so a message moves nothing. */
export function ErrorLine({ error }: { error?: string | undefined }) {
  return (
    <span
      className={styles.groupError}
      role={error ? "alert" : undefined}
      data-field-error={error ? "" : undefined}
    >
      {error}
    </span>
  );
}
