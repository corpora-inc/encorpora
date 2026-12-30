// A second searcher, for the proofs only: exact cover by dancing links, which
// shares no code and no idea with solve.ts. The game never loads it.

import type { Shape } from "./shape.ts"

export function countByCover(shape: Shape, givens: ArrayLike<number>, limit = 2): number {
  const { n, cells } = shape
  // One column for each square, and one for each number in each unit.
  const columns = cells + shape.units.length * n
  const L: number[] = []
  const R: number[] = []
  const U: number[] = []
  const D: number[] = []
  const C: number[] = []
  const S: number[] = []
  for (let i = 0; i <= columns; i++) {
    L.push(i === 0 ? columns : i - 1)
    R.push(i === columns ? 0 : i + 1)
    U.push(i)
    D.push(i)
    C.push(i)
    S.push(0)
  }
  for (let c = 0; c < cells; c++) {
    for (let d = 1; d <= n; d++) {
      if (givens[c] && givens[c] !== d) continue
      const row = [c, ...(shape.unitsOf[c] as readonly number[]).map((u) => cells + u * n + d - 1)]
      const start = L.length
      row.forEach((x, k) => {
        const col = x + 1
        const node = start + k
        L.push(k === 0 ? start + row.length - 1 : node - 1)
        R.push(k === row.length - 1 ? start : node + 1)
        U.push(U[col] as number)
        D.push(col)
        D[U[col] as number] = node
        U[col] = node
        C.push(col)
        S[col] = (S[col] as number) + 1
      })
    }
  }
  const cover = (c: number) => {
    R[L[c] as number] = R[c] as number
    L[R[c] as number] = L[c] as number
    for (let i = D[c] as number; i !== c; i = D[i] as number) {
      for (let j = R[i] as number; j !== i; j = R[j] as number) {
        D[U[j] as number] = D[j] as number
        U[D[j] as number] = U[j] as number
        S[C[j] as number] = (S[C[j] as number] as number) - 1
      }
    }
  }
  const uncover = (c: number) => {
    for (let i = U[c] as number; i !== c; i = U[i] as number) {
      for (let j = L[i] as number; j !== i; j = L[j] as number) {
        S[C[j] as number] = (S[C[j] as number] as number) + 1
        D[U[j] as number] = j
        U[D[j] as number] = j
      }
    }
    R[L[c] as number] = c
    L[R[c] as number] = c
  }
  let found = 0
  const go = (): void => {
    if (R[0] === 0) {
      found++
      return
    }
    let c = R[0] as number
    for (let j = c; j !== 0; j = R[j] as number) if ((S[j] as number) < (S[c] as number)) c = j
    if (S[c] === 0) return
    cover(c)
    for (let r = D[c] as number; r !== c && found < limit; r = D[r] as number) {
      for (let j = R[r] as number; j !== r; j = R[j] as number) cover(C[j] as number)
      go()
      for (let j = L[r] as number; j !== r; j = L[j] as number) uncover(C[j] as number)
    }
    uncover(c)
  }
  go()
  return found
}
