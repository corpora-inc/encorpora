import { createContext, useContext } from "react";

/**
 * Inside a form field's wrapper (a labelled group, as a select's or a text
 * field's): the control is sized as a field, exactly `--field-height` tall,
 * so it meets a text field or a select beside it at top and bottom. A
 * compact `Segmented` reads it.
 */
export const FieldControl = createContext(false);
export const useFieldControl = () => useContext(FieldControl);
