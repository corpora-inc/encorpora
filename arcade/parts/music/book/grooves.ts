// Lifted from beatlounge (corpan/packs/beatlounge/src/rhythm/corpus.ts) by ../bin/lift.ts.
// Do not edit: change it there, then run that. book.test.ts holds the two together.

/** One drum's part: `hits` is how hard each cell is struck, 0 to 100. `key`: the pattern everything else is built on. */
export type Lane = { readonly role: string; readonly key: boolean; readonly hits: readonly number[] }
/** `beats` times `div` cells. */
export type Groove = { readonly id: string; readonly name: string; readonly origin: string; readonly time: string; readonly beats: number; readonly div: number; readonly bpm: number; readonly lanes: readonly Lane[] }

export const sonClave32: Groove = {
  id: "son-clave-3-2", name: "Son Clave (3-2)", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 97, 0, 0, 0, 97, 0, 97, 0, 0, 0] },
  ],
}
export const sonClave23: Groove = {
  id: "son-clave-2-3", name: "Son Clave (2-3)", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 0, 97, 0, 97, 0, 97, 0, 0, 0, 97, 0, 0, 0] },
  ],
}
export const rumbaClave32: Groove = {
  id: "rumba-clave-3-2", name: "Rumba Clave (3-2)", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 0, 97, 0, 0, 97, 0, 97, 0, 0, 0] },
  ],
}
export const guaguanco: Groove = {
  id: "guaguanco", name: "Guaguancó", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 104,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 0, 97, 0, 0, 97, 0, 97, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [70, 0, 0, 0, 0, 0, 70, 0, 70, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 35, 0, 0, 0, 0, 0, 92, 0, 0, 0, 92, 0] },
    { role: "rim", key: false, hits: [0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0] },
  ],
}
export const chaChaCha: Groove = {
  id: "cha-cha-cha", name: "Cha-Cha-Chá", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "cowbell", key: true, hits: [92, 0, 0, 0, 92, 0, 0, 0, 92, 0, 0, 0, 92, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 85, 0, 85, 0] },
    { role: "conga-lo", key: false, hits: [70, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0] },
    { role: "guiro", key: false, hits: [50, 0, 0, 0, 50, 0, 50, 0, 50, 0, 0, 0, 50, 0, 50, 0] },
  ],
}
export const mambo: Groove = {
  id: "mambo", name: "Mambo", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 180,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 0, 97, 0, 97, 0, 97, 0, 0, 0, 97, 0, 0, 0] },
    { role: "cowbell", key: false, hits: [65, 0, 65, 0, 65, 0, 65, 0, 65, 0, 65, 0, 65, 0, 65, 0] },
    { role: "conga-lo", key: false, hits: [70, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0] },
  ],
}
export const songo: Groove = {
  id: "songo", name: "Songo", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 0, 97, 0, 0, 97, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [0, 0, 0, 90, 0, 0, 90, 0, 0, 0, 0, 90, 0, 0, 90, 0] },
    { role: "snare", key: false, hits: [0, 0, 35, 0, 0, 0, 35, 0, 0, 0, 92, 0, 0, 0, 35, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const congaComparsa: Groove = {
  id: "conga-comparsa", name: "Conga (Comparsa)", origin: "Cuba (Santiago)", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "cowbell", key: true, hits: [92, 0, 0, 0, 92, 0, 0, 0, 92, 0, 0, 0, 92, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 75, 0, 75, 0, 0, 0, 0, 0, 75, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 85, 85, 0, 0, 0, 0, 0, 0, 85, 85, 0, 0, 0] },
    { role: "surdo", key: false, hits: [0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0] },
  ],
}
export const boleroCuban: Groove = {
  id: "bolero-cuban", name: "Bolero", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 72,
  lanes: [
    { role: "clave", key: true, hits: [72, 0, 0, 72, 0, 0, 72, 0, 0, 0, 72, 0, 72, 0, 0, 0] },
    { role: "sidestick", key: false, hits: [0, 0, 0, 0, 55, 0, 0, 0, 0, 0, 0, 0, 55, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [50, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0] },
    { role: "shaker", key: false, hits: [40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0] },
  ],
}
export const guajira: Groove = {
  id: "guajira", name: "Guajira", origin: "Cuba", time: "12/8", beats: 4, div: 3, bpm: 96,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 97, 0, 97, 0, 0, 97, 0, 0, 97, 0] },
    { role: "cowbell", key: false, hits: [60, 0, 0, 60, 0, 0, 60, 0, 0, 60, 0, 0] },
    { role: "conga-lo", key: false, hits: [65, 0, 0, 0, 0, 0, 65, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 80, 0] },
  ],
}
export const mozambique: Groove = {
  id: "mozambique", name: "Mozambique", origin: "Cuba (Havana)", time: "4/4", beats: 4, div: 4, bpm: 104,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 0, 97, 0, 0, 97, 0, 97, 0, 0, 0] },
    { role: "cowbell", key: false, hits: [70, 0, 70, 70, 0, 0, 70, 0, 70, 0, 70, 70, 0, 0, 70, 0] },
    { role: "conga-lo", key: false, hits: [80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 92, 0, 35, 0, 0, 0, 0, 0, 92, 0, 35, 0] },
  ],
}
export const pilon: Groove = {
  id: "pilon", name: "Pilón", origin: "Cuba", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "cowbell", key: true, hits: [87, 0, 0, 0, 87, 0, 0, 0, 87, 0, 0, 0, 87, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [0, 0, 80, 0, 0, 0, 80, 0, 0, 0, 80, 0, 0, 0, 80, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0] },
    { role: "maracas", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const bembe: Groove = {
  id: "bembe", name: "Bembé (6/8)", origin: "Cuba (Yoruba)", time: "12/8", beats: 4, div: 3, bpm: 112,
  lanes: [
    { role: "agogo", key: true, hits: [77, 0, 77, 0, 77, 77, 0, 77, 0, 77, 0, 77] },
    { role: "conga-lo", key: false, hits: [80, 0, 0, 0, 80, 0, 0, 0, 80, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 70, 0, 0, 0, 70, 0, 0, 0, 70, 0] },
    { role: "shekere", key: false, hits: [45, 0, 0, 45, 0, 0, 45, 0, 0, 45, 0, 0] },
  ],
}
export const samba: Groove = {
  id: "samba", name: "Samba", origin: "Brazil (Rio)", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "surdo", key: true, hits: [0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0] },
    { role: "surdo-hi", key: false, hits: [60, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0] },
    { role: "ganza", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
    { role: "tamborim", key: false, hits: [60, 0, 0, 60, 60, 0, 0, 60, 60, 0, 0, 60, 60, 0, 0, 60] },
    { role: "caixa", key: false, hits: [82, 0, 25, 0, 82, 0, 25, 0, 82, 0, 25, 0, 82, 0, 25, 0] },
  ],
}
export const bossaNova: Groove = {
  id: "bossa-nova", name: "Bossa Nova", origin: "Brazil (Rio)", time: "4/4", beats: 4, div: 4, bpm: 130,
  lanes: [
    { role: "rim", key: true, hits: [72, 0, 0, 72, 0, 0, 72, 0, 0, 0, 72, 0, 72, 0, 0, 0] },
    { role: "kick", key: false, hits: [75, 0, 0, 0, 0, 0, 75, 0, 75, 0, 0, 0, 0, 0, 75, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0] },
  ],
}
export const partidoAlto: Groove = {
  id: "partido-alto", name: "Partido Alto", origin: "Brazil", time: "4/4", beats: 4, div: 4, bpm: 104,
  lanes: [
    { role: "tamborim", key: true, hits: [0, 0, 82, 82, 0, 0, 82, 0, 82, 0, 0, 82, 0, 0, 82, 0] },
    { role: "surdo", key: false, hits: [0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0] },
    { role: "ganza", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
    { role: "pandeiro", key: false, hits: [50, 0, 0, 50, 50, 0, 0, 50, 50, 0, 0, 50, 50, 0, 0, 50] },
  ],
}
export const baiao: Groove = {
  id: "baiao", name: "Baião", origin: "Brazil (Northeast)", time: "4/4", beats: 4, div: 4, bpm: 110,
  lanes: [
    { role: "surdo", key: true, hits: [100, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { role: "hi-tom", key: false, hits: [0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0] },
    { role: "triangle", key: false, hits: [45, 0, 45, 45, 45, 0, 45, 0, 45, 0, 45, 45, 45, 0, 45, 0] },
  ],
}
export const maracatu: Groove = {
  id: "maracatu", name: "Maracatu", origin: "Brazil (Pernambuco)", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "surdo", key: true, hits: [100, 0, 0, 100, 0, 0, 100, 0, 100, 0, 0, 0, 0, 0, 100, 0] },
    { role: "caixa", key: false, hits: [45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45, 45] },
    { role: "agogo", key: false, hits: [60, 0, 0, 0, 60, 0, 60, 0, 0, 0, 60, 0, 60, 0, 0, 0] },
  ],
}
export const afoxe: Groove = {
  id: "afoxe", name: "Afoxé (Ijexá)", origin: "Brazil (Bahia)", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "agogo", key: true, hits: [72, 0, 0, 72, 72, 0, 0, 72, 72, 0, 0, 72, 72, 0, 0, 72] },
    { role: "surdo", key: false, hits: [0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0] },
    { role: "shekere", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const frevo: Groove = {
  id: "frevo", name: "Frevo", origin: "Brazil (Recife)", time: "2/2", beats: 4, div: 4, bpm: 160,
  lanes: [
    { role: "caixa", key: true, hits: [82, 0, 82, 0, 82, 0, 82, 0, 82, 0, 82, 0, 82, 0, 82, 0] },
    { role: "surdo", key: false, hits: [90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 30, 0, 87, 0, 30, 0, 0, 0, 30, 0, 87, 0, 30, 0] },
  ],
}
export const reggaetonDembow: Groove = {
  id: "reggaeton-dembow", name: "Reggaetón (Dembow)", origin: "Puerto Rico / Panama", time: "4/4", beats: 4, div: 4, bpm: 95,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 97, 0, 0, 97, 0, 0, 0, 0, 97, 0, 0, 97, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 95, 0, 95, 0, 0, 0, 0, 0, 95, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const reggaeOneDrop: Groove = {
  id: "reggae-one-drop", name: "Reggae (One Drop)", origin: "Jamaica", time: "4/4", beats: 4, div: 4, bpm: 76,
  lanes: [
    { role: "kick", key: true, hits: [0, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 45, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0, 45, 0] },
  ],
}
export const reggaeSteppers: Groove = {
  id: "reggae-steppers", name: "Reggae (Steppers)", origin: "Jamaica", time: "4/4", beats: 4, div: 4, bpm: 78,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 50, 0] },
  ],
}
export const dancehall: Groove = {
  id: "dancehall", name: "Dancehall", origin: "Jamaica", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 95, 0, 0, 0, 0, 95, 0, 95, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const soca: Groove = {
  id: "soca", name: "Soca", origin: "Trinidad & Tobago", time: "4/4", beats: 4, div: 4, bpm: 130,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0] },
    { role: "cowbell", key: false, hits: [50, 0, 0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 50, 0, 0, 0] },
  ],
}
export const calypso: Groove = {
  id: "calypso", name: "Calypso", origin: "Trinidad & Tobago", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 97, 0, 0, 0, 97, 0, 97, 0, 0, 0] },
    { role: "cowbell", key: false, hits: [55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0] },
    { role: "kick", key: false, hits: [85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0] },
  ],
}
export const merengue: Groove = {
  id: "merengue", name: "Merengue", origin: "Dominican Republic", time: "4/4", beats: 4, div: 4, bpm: 140,
  lanes: [
    { role: "guira", key: true, hits: [62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0] },
    { role: "conga-lo", key: false, hits: [85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 70, 0, 0, 0, 70, 0, 0, 0, 70, 0, 0, 0, 70] },
    { role: "kick", key: false, hits: [85, 0, 0, 0, 85, 0, 0, 0, 85, 0, 0, 0, 85, 0, 0, 0] },
  ],
}
export const bomba: Groove = {
  id: "bomba", name: "Bomba (Sicá)", origin: "Puerto Rico", time: "4/4", beats: 4, div: 4, bpm: 110,
  lanes: [
    { role: "conga-lo", key: true, hits: [92, 0, 0, 92, 0, 0, 0, 0, 92, 0, 0, 92, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0] },
    { role: "cua", key: false, hits: [50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0] },
    { role: "maracas", key: false, hits: [45, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0] },
  ],
}
export const plena: Groove = {
  id: "plena", name: "Plena", origin: "Puerto Rico", time: "4/4", beats: 4, div: 4, bpm: 116,
  lanes: [
    { role: "pandeiro", key: true, hits: [82, 0, 0, 0, 82, 0, 0, 0, 82, 0, 0, 0, 82, 0, 0, 0] },
    { role: "tambourine", key: false, hits: [0, 0, 55, 55, 0, 0, 55, 55, 0, 0, 55, 55, 0, 0, 55, 55] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0] },
  ],
}
export const cumbia: Groove = {
  id: "cumbia", name: "Cumbia", origin: "Colombia", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "guira", key: true, hits: [62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0, 62, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0, 70, 0] },
  ],
}
export const salsaCascara: Groove = {
  id: "salsa-cascara", name: "Salsa (Cáscara)", origin: "Cuba / NYC", time: "4/4", beats: 4, div: 4, bpm: 180,
  lanes: [
    { role: "cascara", key: true, hits: [72, 0, 72, 72, 0, 0, 72, 0, 72, 0, 72, 72, 0, 0, 72, 0] },
    { role: "clave", key: false, hits: [70, 0, 0, 70, 0, 0, 70, 0, 0, 0, 70, 0, 70, 0, 0, 0] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0] },
  ],
}
export const fourOnTheFloor: Groove = {
  id: "four-on-the-floor", name: "Four on the Floor (House)", origin: "USA (Chicago)", time: "4/4", beats: 4, div: 4, bpm: 124,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 50, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0] },
    { role: "clap", key: false, hits: [0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0] },
  ],
}
export const disco: Groove = {
  id: "disco", name: "Disco", origin: "USA", time: "4/4", beats: 4, div: 4, bpm: 118,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0] },
  ],
}
export const boomBap: Groove = {
  id: "boom-bap", name: "Hip-Hop (Boom Bap)", origin: "USA (NYC)", time: "4/4", beats: 4, div: 4, bpm: 90,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 0, 0, 0, 100, 100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const trap: Groove = {
  id: "trap", name: "Trap", origin: "USA (Atlanta)", time: "4/4", beats: 4, div: 4, bpm: 140,
  lanes: [
    { role: "clap", key: true, hits: [0, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 95, 0, 95, 0, 0, 95, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const funkTheOne: Groove = {
  id: "funk-the-one", name: "Funk (The One)", origin: "USA", time: "4/4", beats: 4, div: 4, bpm: 104,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { role: "kick", key: false, hits: [0, 0, 0, 80, 0, 0, 80, 0, 0, 0, 80, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 97, 0, 0, 40, 0, 0, 0, 0, 97, 0, 40, 0] },
    { role: "closed-hat", key: false, hits: [50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0] },
  ],
}
export const motown: Groove = {
  id: "motown", name: "Motown", origin: "USA (Detroit)", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "tambourine", key: false, hits: [55, 0, 0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 55, 0, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const secondLine: Groove = {
  id: "second-line", name: "New Orleans (Second Line)", origin: "USA (New Orleans)", time: "4/4", beats: 4, div: 4, bpm: 96,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 100, 0, 0, 0, 0, 100, 0, 100, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 35, 0, 92, 0, 92, 0, 0, 0, 35, 0, 92, 0, 35, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const swing: Groove = {
  id: "swing", name: "Swing (Jazz)", origin: "USA", time: "4/4 swing", beats: 4, div: 3, bpm: 140,
  lanes: [
    { role: "ride", key: true, hits: [82, 0, 0, 82, 0, 82, 82, 0, 0, 82, 0, 82] },
    { role: "pedal-hat", key: false, hits: [0, 0, 0, 55, 0, 0, 0, 0, 0, 55, 0, 0] },
    { role: "kick", key: false, hits: [40, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0] },
  ],
}
export const shuffle: Groove = {
  id: "shuffle", name: "Shuffle", origin: "USA", time: "4/4 shuffle", beats: 4, div: 3, bpm: 110,
  lanes: [
    { role: "closed-hat", key: true, hits: [62, 0, 62, 62, 0, 62, 62, 0, 62, 62, 0, 62] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 85, 0, 0, 0, 0, 0, 85, 0, 0] },
  ],
}
export const blues128: Groove = {
  id: "blues-12-8", name: "12/8 Blues", origin: "USA", time: "12/8", beats: 4, div: 3, bpm: 60,
  lanes: [
    { role: "ride", key: true, hits: [67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 85, 0, 0, 0, 0, 0, 85, 0, 0] },
  ],
}
export const rockBackbeat: Groove = {
  id: "rock-backbeat", name: "Rock (Backbeat)", origin: "USA / UK", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 0, 0, 95, 0, 0, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0, 50, 0] },
  ],
}
export const countryTrain: Groove = {
  id: "country-train", name: "Country (Train Beat)", origin: "USA (Nashville)", time: "4/4", beats: 4, div: 4, bpm: 132,
  lanes: [
    { role: "snare", key: true, hits: [25, 0, 25, 0, 82, 0, 25, 0, 25, 0, 25, 0, 82, 0, 25, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0] },
  ],
}
export const gospelShout: Groove = {
  id: "gospel-shout", name: "Gospel (Shout)", origin: "USA", time: "12/8", beats: 4, div: 3, bpm: 150,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 97, 0, 0, 0, 0, 0, 97, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 90, 0, 90, 0, 0, 0, 90, 0] },
    { role: "ride", key: false, hits: [50, 0, 50, 50, 0, 50, 50, 0, 50, 50, 0, 50] },
    { role: "pedal-hat", key: false, hits: [0, 0, 0, 55, 0, 0, 0, 0, 0, 55, 0, 0] },
  ],
}
export const surf: Groove = {
  id: "surf", name: "Surf Rock", origin: "USA (California)", time: "4/4", beats: 4, div: 4, bpm: 160,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 90, 0, 0, 0, 0, 90, 0, 0, 90, 0, 0, 0, 0] },
    { role: "lo-tom", key: false, hits: [0, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0, 70, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const halfTime: Groove = {
  id: "half-time", name: "Half-Time", origin: "USA", time: "4/4", beats: 4, div: 4, bpm: 85,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 95, 0, 0, 0, 95, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const drumAndBass: Groove = {
  id: "drum-and-bass", name: "Drum & Bass", origin: "UK", time: "4/4", beats: 4, div: 4, bpm: 174,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 0, 0, 0, 0, 95, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 45, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0, 45, 0] },
    { role: "closed-hat", key: false, hits: [5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0] },
  ],
}
export const amenBreak: Groove = {
  id: "amen-break", name: "Amen Break", origin: "USA / UK", time: "4/4", beats: 4, div: 4, bpm: 138,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 97, 0, 0, 97, 0, 97, 0, 0, 97] },
    { role: "kick", key: false, hits: [95, 0, 95, 0, 0, 0, 0, 0, 0, 0, 95, 0, 0, 0, 0, 0] },
    { role: "ride", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const breakbeat: Groove = {
  id: "breakbeat", name: "Breakbeat", origin: "UK / USA", time: "4/4", beats: 4, div: 4, bpm: 130,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 95, 0, 95, 0, 0, 95, 0, 0, 0, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 0, 0] },
  ],
}
export const dub: Groove = {
  id: "dub", name: "Dub", origin: "Jamaica / UK", time: "4/4", beats: 4, div: 4, bpm: 70,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0] },
  ],
}
export const techno: Groove = {
  id: "techno", name: "Techno", origin: "USA (Detroit) / Germany", time: "4/4", beats: 4, div: 4, bpm: 132,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 45, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 50, 0] },
  ],
}
export const garage2step: Groove = {
  id: "garage-2step", name: "UK Garage (2-Step)", origin: "UK", time: "4/4", beats: 4, div: 4, bpm: 132,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 92, 0, 0, 0, 0, 0, 0, 0, 92, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 0, 95, 0, 0, 95, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 45, 0, 0, 45, 45, 0, 0, 45, 0, 45, 0, 0, 45, 0] },
  ],
}
export const footwork: Groove = {
  id: "footwork", name: "Footwork (Juke)", origin: "USA (Chicago)", time: "4/4", beats: 4, div: 4, bpm: 160,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 100, 0, 100, 0, 0, 100, 0, 0, 100, 0, 100, 0, 0] },
    { role: "clap", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0] },
  ],
}
export const dubstep: Groove = {
  id: "dubstep", name: "Dubstep", origin: "UK", time: "4/4", beats: 4, div: 4, bpm: 140,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "kick", key: false, hits: [95, 0, 0, 0, 0, 0, 0, 0, 0, 0, 95, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0, 40, 0] },
    { role: "open-hat", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0] },
  ],
}
export const electro: Groove = {
  id: "electro", name: "Electro", origin: "USA", time: "4/4", beats: 4, div: 4, bpm: 128,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 0, 0, 100, 0, 100, 0, 0, 100, 0, 0, 0, 0] },
    { role: "clap", key: false, hits: [0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0, 60] },
  ],
}
export const gabber: Groove = {
  id: "gabber", name: "Gabber", origin: "Netherlands", time: "4/4", beats: 4, div: 4, bpm: 180,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "kick", key: false, hits: [0, 0, 70, 0, 0, 0, 70, 0, 0, 0, 70, 0, 0, 0, 70, 0] },
    { role: "clap", key: false, hits: [0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0] },
  ],
}
export const afrobeat: Groove = {
  id: "afrobeat", name: "Afrobeat", origin: "Nigeria", time: "4/4", beats: 4, div: 4, bpm: 110,
  lanes: [
    { role: "clave", key: true, hits: [97, 0, 0, 97, 0, 0, 97, 0, 0, 0, 97, 0, 97, 0, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 90, 0, 90, 0, 0, 0, 0, 0, 90, 0] },
    { role: "snare", key: false, hits: [0, 0, 30, 0, 87, 0, 30, 0, 0, 0, 30, 0, 87, 0, 30, 0] },
    { role: "shekere", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0] },
  ],
}
export const highlife: Groove = {
  id: "highlife", name: "Highlife", origin: "Ghana", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "agogo", key: true, hits: [72, 0, 72, 0, 72, 0, 0, 72, 0, 72, 0, 72, 72, 0, 72, 0] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0] },
    { role: "shaker", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const soukous: Groove = {
  id: "soukous", name: "Soukous", origin: "DR Congo", time: "4/4", beats: 4, div: 4, bpm: 138,
  lanes: [
    { role: "snare", key: true, hits: [0, 0, 0, 0, 92, 0, 0, 0, 0, 0, 0, 0, 92, 0, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 60, 0, 0, 0, 60, 0, 0, 0, 60, 0, 0, 0, 60, 0] },
  ],
}
export const gnawa: Groove = {
  id: "gnawa", name: "Gnawa", origin: "Morocco", time: "6/8", beats: 2, div: 3, bpm: 90,
  lanes: [
    { role: "djembe", key: true, hits: [100, 0, 0, 100, 0, 0] },
    { role: "djembe-slap", key: false, hits: [0, 0, 70, 0, 0, 70] },
    { role: "castanets", key: false, hits: [45, 45, 45, 45, 45, 45] },
  ],
}
export const kpanlogo: Groove = {
  id: "kpanlogo", name: "Kpanlogo", origin: "Ghana (Ga)", time: "4/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "agogo", key: true, hits: [72, 0, 0, 72, 72, 0, 72, 0, 72, 0, 0, 72, 72, 0, 72, 0] },
    { role: "conga-lo", key: false, hits: [80, 0, 0, 0, 0, 0, 80, 0, 80, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 75, 0, 75, 0, 0, 0] },
    { role: "shaker", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const bikutsi: Groove = {
  id: "bikutsi", name: "Bikutsi", origin: "Cameroon", time: "12/8", beats: 4, div: 3, bpm: 130,
  lanes: [
    { role: "conga-lo", key: true, hits: [97, 0, 0, 97, 0, 0, 97, 0, 0, 97, 0, 0] },
    { role: "conga-hi", key: false, hits: [0, 0, 75, 0, 0, 75, 0, 0, 75, 0, 0, 75] },
    { role: "shekere", key: false, hits: [45, 45, 0, 45, 45, 0, 45, 45, 0, 45, 45, 0] },
  ],
}
export const tango: Groove = {
  id: "tango", name: "Tango", origin: "Argentina / Uruguay", time: "4/4", beats: 4, div: 4, bpm: 116,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "rim", key: false, hits: [0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0, 60, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0] },
  ],
}
export const milonga: Groove = {
  id: "milonga", name: "Milonga", origin: "Argentina / Uruguay", time: "4/4", beats: 4, div: 4, bpm: 100,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 100, 0, 0, 0, 0, 100, 0, 0, 100, 0, 0, 0, 0] },
    { role: "rim", key: false, hits: [55, 0, 0, 55, 0, 0, 55, 0, 55, 0, 0, 55, 0, 0, 55, 0] },
  ],
}
export const waltz: Groove = {
  id: "waltz", name: "Waltz", origin: "Austria / Germany", time: "3/4", beats: 3, div: 4, bpm: 150,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 60, 0, 0, 0, 60, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [40, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0, 0] },
  ],
}
export const polka: Groove = {
  id: "polka", name: "Polka", origin: "Central Europe", time: "2/4", beats: 4, div: 4, bpm: 120,
  lanes: [
    { role: "kick", key: true, hits: [100, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0, 75, 0, 0, 0] },
    { role: "closed-hat", key: false, hits: [45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0, 45, 0] },
  ],
}
export const buleria: Groove = {
  id: "bulería", name: "Bulería (Flamenco)", origin: "Spain (Andalusia)", time: "12 compás", beats: 12, div: 1, bpm: 200,
  lanes: [
    { role: "palmas", key: true, hits: [65, 65, 77, 65, 65, 77, 65, 77, 65, 77, 65, 77] },
    { role: "castanets", key: false, hits: [0, 0, 70, 0, 0, 70, 0, 70, 0, 70, 0, 70] },
  ],
}
export const rumbaFlamenca: Groove = {
  id: "rumba-flamenca", name: "Rumba Flamenca", origin: "Spain", time: "4/4", beats: 4, div: 4, bpm: 104,
  lanes: [
    { role: "palmas", key: true, hits: [72, 0, 0, 72, 72, 0, 72, 0, 72, 0, 0, 72, 72, 0, 72, 0] },
    { role: "conga-lo", key: false, hits: [85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0] },
    { role: "conga-slap", key: false, hits: [0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0] },
  ],
}
export const sevillanas: Groove = {
  id: "sevillanas", name: "Sevillanas", origin: "Spain (Seville)", time: "3/4", beats: 3, div: 4, bpm: 140,
  lanes: [
    { role: "palmas", key: true, hits: [72, 0, 0, 0, 72, 0, 0, 0, 72, 0, 0, 0] },
    { role: "castanets", key: false, hits: [55, 0, 55, 0, 55, 0, 55, 0, 55, 0, 55, 0] },
    { role: "conga-lo", key: false, hits: [80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  ],
}
export const pasoDoble: Groove = {
  id: "paso-doble", name: "Paso Doble", origin: "Spain", time: "2/4", beats: 4, div: 4, bpm: 124,
  lanes: [
    { role: "snare", key: true, hits: [97, 0, 0, 0, 0, 0, 0, 0, 97, 0, 0, 0, 0, 0, 0, 0] },
    { role: "kick", key: false, hits: [90, 0, 0, 0, 90, 0, 0, 0, 90, 0, 0, 0, 90, 0, 0, 0] },
    { role: "snare", key: false, hits: [0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0] },
  ],
}
export const tarantella: Groove = {
  id: "tarantella", name: "Tarantella", origin: "Italy (South)", time: "6/8", beats: 4, div: 3, bpm: 150,
  lanes: [
    { role: "tambourine", key: true, hits: [82, 0, 0, 82, 0, 0, 82, 0, 0, 82, 0, 0] },
    { role: "tambourine", key: false, hits: [0, 40, 40, 0, 40, 40, 0, 40, 40, 0, 40, 40] },
    { role: "conga-lo", key: false, hits: [75, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0] },
  ],
}
export const maqsum: Groove = {
  id: "maqsum", name: "Maqsūm", origin: "Egypt / Levant", time: "4/4", beats: 4, div: 2, bpm: 110,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 100, 0, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 70, 0, 0, 70, 0, 70] },
  ],
}
export const baladi: Groove = {
  id: "baladi", name: "Baladi", origin: "Egypt", time: "4/4", beats: 4, div: 2, bpm: 100,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 100, 0, 0, 100, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 0, 70, 0, 70, 0, 70] },
  ],
}
export const saidi: Groove = {
  id: "saidi", name: "Saïdi", origin: "Egypt (Upper)", time: "4/4", beats: 4, div: 2, bpm: 108,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 100, 100, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 70, 0, 0, 0, 0, 70] },
  ],
}
export const ayoub: Groove = {
  id: "ayoub", name: "Ayyūb", origin: "Egypt / Sudan", time: "2/4", beats: 2, div: 2, bpm: 120,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 100] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 70, 0] },
  ],
}
export const malfuf: Groove = {
  id: "malfuf", name: "Malfūf", origin: "Levant", time: "2/4", beats: 2, div: 4, bpm: 120,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 0, 0, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 0, 70, 0, 0, 70, 0] },
  ],
}
export const chiftetelli: Groove = {
  id: "chiftetelli", name: "Çiftetelli", origin: "Turkey / Greece", time: "4/4", beats: 4, div: 2, bpm: 90,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 100, 100, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 65, 0, 0, 0, 65, 65] },
    { role: "riq", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const wahda: Groove = {
  id: "wahda", name: "Waḥda", origin: "Egypt", time: "4/4", beats: 4, div: 2, bpm: 70,
  lanes: [
    { role: "doumbek", key: true, hits: [100, 0, 0, 0, 100, 0, 0, 0] },
    { role: "doumbek-tek", key: false, hits: [0, 0, 0, 60, 0, 60, 60, 0] },
    { role: "riq", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const samai: Groove = {
  id: "samai", name: "Samāʿī (10/8)", origin: "Turkey / Levant", time: "10/8", beats: 10, div: 1, bpm: 110,
  lanes: [
    { role: "doumbek", key: true, hits: [97, 0, 0, 85, 85, 97, 0, 85, 0, 0] },
    { role: "riq", key: false, hits: [40, 0, 40, 0, 40, 0, 40, 0, 40, 0] },
  ],
}
export const teental: Groove = {
  id: "teental", name: "Teental (16)", origin: "India (Hindustani)", time: "16/4", beats: 16, div: 1, bpm: 120,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 70, 70, 82, 70, 70, 70, 0, 70, 70, 70, 82, 70, 70, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0] },
  ],
}
export const jhaptal: Groove = {
  id: "jhaptal", name: "Jhaptal (10)", origin: "India (Hindustani)", time: "10/4", beats: 10, div: 1, bpm: 110,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 82, 70, 70, 82, 70, 82, 70, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 0, 85, 0, 0, 0, 0] },
  ],
}
export const rupak: Groove = {
  id: "rupak", name: "Rupak (7)", origin: "India (Hindustani)", time: "7/4", beats: 7, div: 1, bpm: 120,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 70, 82, 70, 82, 70] },
    { role: "tabla-bass", key: false, hits: [0, 0, 0, 85, 0, 85, 0] },
  ],
}
export const dadra: Groove = {
  id: "dadra", name: "Dadra (6)", origin: "India (light classical)", time: "6/4", beats: 6, div: 1, bpm: 120,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 70, 82, 70, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 0, 0] },
  ],
}
export const ektal: Groove = {
  id: "ektal", name: "Ektal (12)", origin: "India (Hindustani)", time: "12/4", beats: 12, div: 1, bpm: 96,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 82, 70, 82, 70, 82, 70, 82, 70, 82, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 85, 0, 0, 0, 85, 0, 0, 0] },
  ],
}
export const keherwa: Groove = {
  id: "keherwa", name: "Keherwa (8)", origin: "India (light classical)", time: "8/4", beats: 8, div: 1, bpm: 120,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 70, 70, 82, 70, 70, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 85, 0, 0, 0] },
  ],
}
export const deepchandi: Groove = {
  id: "deepchandi", name: "Deepchandi (14)", origin: "India (Hindustani)", time: "14/4", beats: 14, div: 1, bpm: 110,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 70, 82, 70, 70, 70, 82, 70, 70, 82, 70, 70, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0] },
  ],
}
export const chautal: Groove = {
  id: "chautal", name: "Chautal (12)", origin: "India (Hindustani)", time: "12/4", beats: 12, div: 1, bpm: 120,
  lanes: [
    { role: "tabla", key: true, hits: [82, 70, 82, 70, 82, 70, 82, 70, 82, 70, 82, 70] },
    { role: "tabla-bass", key: false, hits: [85, 0, 0, 0, 85, 0, 0, 0, 85, 0, 0, 0] },
  ],
}
