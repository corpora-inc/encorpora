/**
 * The repo's text-form sources of truth, imported through the bundler.
 * The Node loaders (loadCells, loadContrasts, loadCapsules) cannot run in
 * a browser; they existed to enforce validation, so this module enforces
 * the same validation at load and fails fast on bad data.
 */
import { validateCell, type TransferCell } from "@corpan-beyond/schema";
import {
  validateContrast,
  type PerceptionContrast,
} from "@corpan-beyond/engine-perception/browser";
import {
  validateCapsule,
  type GrammarCapsule,
} from "@corpan-beyond/engine-grammar/browser";

import aus from "../../../../data/matrix/en/aus.json" with { type: "json" };
import dra from "../../../../data/matrix/en/dra.json" with { type: "json" };
import ger from "../../../../data/matrix/en/ger.json" with { type: "json" };
import gsi from "../../../../data/matrix/en/gsi.json" with { type: "json" };
import ia from "../../../../data/matrix/en/ia.json" with { type: "json" };
import jpn from "../../../../data/matrix/en/jpn.json" with { type: "json" };
import kor from "../../../../data/matrix/en/kor.json" with { type: "json" };
import rom from "../../../../data/matrix/en/rom.json" with { type: "json" };
import sin from "../../../../data/matrix/en/sin.json" with { type: "json" };
import slb from "../../../../data/matrix/en/slb.json" with { type: "json" };
import tur from "../../../../data/matrix/en/tur.json" with { type: "json" };
import tv from "../../../../data/matrix/en/tv.json" with { type: "json" };
import contrastsJson from "../../../../data/perception/en/contrasts.json" with { type: "json" };
import articlesJson from "../../../../data/capsules/en/articles.json" with { type: "json" };

const fail = (what: string, errors: string[]): never => {
  throw new Error(`invalid ${what}: ${errors.join("; ")}`);
};

export const CELLS: readonly TransferCell[] = [
  aus,
  dra,
  ger,
  gsi,
  ia,
  jpn,
  kor,
  rom,
  sin,
  slb,
  tur,
  tv,
].map((raw) => raw as unknown as TransferCell);
{
  const errors = CELLS.flatMap((cell) =>
    validateCell(cell).map((e) => `${cell.l1}: ${e}`),
  );
  if (errors.length > 0) fail("transfer cell data", errors);
}

export const CONTRASTS: readonly PerceptionContrast[] = (
  contrastsJson as unknown as PerceptionContrast[]
).slice();
{
  const errors = CONTRASTS.flatMap((contrast) =>
    validateContrast(contrast).map((e) => `${contrast.id}: ${e}`),
  );
  if (errors.length > 0) fail("perception contrast data", errors);
}

export const CAPSULES: readonly GrammarCapsule[] = [
  articlesJson as unknown as GrammarCapsule,
];
{
  const errors = CAPSULES.flatMap((capsule) =>
    validateCapsule(capsule).map((e) => `${capsule.id}: ${e}`),
  );
  if (errors.length > 0) fail("grammar capsule data", errors);
}
