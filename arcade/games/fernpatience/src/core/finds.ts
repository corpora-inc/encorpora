// What a finished game presses into the leaf book: 48 finds from a woodland
// floor, eight to a page, each with one true thing about it. `art` tells the
// painter (src/game/finds-art.ts) how it is made.

export type Art =
  | { readonly kind: "leaf"; readonly shape: "oak" | "maple" | "birch" | "beech" | "ginkgo" | "holly" | "willow" | "rowan"; readonly tone: string; readonly vein: string }
  | { readonly kind: "frond"; readonly shape: "male" | "hart" | "maiden" | "spleen" | "oakfern" | "horsetail" | "moss" | "curl"; readonly tone: string; readonly vein: string }
  | { readonly kind: "cap"; readonly shape: "round" | "flat" | "cone" | "horn" | "shelf" | "puff" | "honey" | "cup"; readonly tone: string; readonly vein: string }
  | { readonly kind: "seed"; readonly shape: "acorn" | "cone" | "key" | "conker" | "berries" | "hip" | "hazel" | "clock"; readonly tone: string; readonly vein: string }
  | { readonly kind: "feather"; readonly shape: "bar" | "spot" | "plain" | "eye" | "fluff" | "tip" | "streak" | "wave"; readonly tone: string; readonly vein: string }
  | { readonly kind: "wing"; readonly shape: "broad" | "tail" | "round" | "comma" | "moon" | "hawk" | "plume" | "dragon"; readonly tone: string; readonly vein: string }

export type Find = { readonly id: number; readonly name: string; readonly fact: string; readonly art: Art }
export type Page = { readonly name: string; readonly finds: readonly Find[] }

type Row<K extends Art["kind"]> = readonly [name: string, shape: Extract<Art, { kind: K }>["shape"], tone: string, vein: string, fact: string]

const page = <K extends Art["kind"]>(at: number, name: string, kind: K, rows: readonly Row<K>[]): Page => ({
  name,
  finds: rows.map(([title, shape, tone, vein, fact], i) => ({ id: at * 8 + i, name: title, fact, art: { kind, shape, tone, vein } as unknown as Art })),
})

export const PAGES: readonly Page[] = [
  page(0, "Leaves", "leaf", [
    ["Oak leaf", "oak", "#a8742c", "#6d4412", "Many young oaks keep their brown leaves all winter."],
    ["Maple leaf", "maple", "#d8492a", "#8c2413", "Autumn reds are made fresh, just before the leaf falls."],
    ["Birch leaf", "birch", "#d9ab2e", "#8f6a10", "Birches are among the first trees to grow on bare ground."],
    ["Beech leaf", "beech", "#7f9a3a", "#4d6420", "A new beech leaf has soft hairs along its edge."],
    ["Ginkgo leaf", "ginkgo", "#e3bd3c", "#9c7a14", "Trees much like this one grew before there were birds."],
    ["Holly leaf", "holly", "#2f7a4c", "#174a2b", "High on a holly, many leaves grow no prickles."],
    ["Willow leaf", "willow", "#8fae5a", "#58752c", "A willow twig pushed in wet soil can grow into a tree."],
    ["Rowan leaf", "rowan", "#c8622e", "#7d3511", "One rowan leaf is made of many small leaflets."],
  ]),
  page(1, "Ferns and mosses", "frond", [
    ["Male fern", "male", "#3f8a4a", "#1f5429", "Ferns never flower. They grow from spores."],
    ["Hart's tongue", "hart", "#4c9a3c", "#28601d", "This fern has one long leaf with no cuts at all."],
    ["Maidenhair", "maiden", "#6fae62", "#2d2a24", "Water rolls off its leaflets and leaves them dry."],
    ["Spleenwort", "spleen", "#5a8f4c", "#3a2a20", "It can live in the cracks of an old stone wall."],
    ["Oak fern", "oakfern", "#79b85a", "#3e6d29", "Its leaf opens in three parts, like three small ferns."],
    ["Horsetail", "horsetail", "#6a9a6a", "#2f5f3f", "Long ago some of its relatives grew as tall as trees."],
    ["Cushion moss", "moss", "#7fa83c", "#4a6a1c", "Moss has no roots. It drinks through its leaves."],
    ["Fiddlehead", "curl", "#5f9e46", "#305f22", "A new fern leaf starts out rolled up and slowly uncurls."],
  ]),
  page(2, "Mushrooms", "cap", [
    ["Penny bun", "round", "#a5642f", "#f0dcb4", "It trades with tree roots: minerals for sugar."],
    ["Parasol", "flat", "#cdb08a", "#8a6b45", "Its cap opens wide, like the thing it is named for."],
    ["Ink cap", "cone", "#e6dfd2", "#4b433d", "An old ink cap melts into black ink."],
    ["Horn of plenty", "horn", "#5b5148", "#2f2924", "It is hollow all the way down, like a trumpet."],
    ["Turkey tail", "shelf", "#8a6f5c", "#e4d1b4", "It grows in striped shelves on fallen wood."],
    ["Puffball", "puff", "#eee6d4", "#b9a988", "A raindrop is enough to make it puff out spores."],
    ["Honey fungus", "honey", "#d59a3e", "#8a5a1c", "One honey fungus can spread wider than a village."],
    ["Elf cup", "cup", "#d3332b", "#f4b9a6", "Scarlet elf cups come up on dead twigs in winter."],
  ]),
  page(3, "Seeds and berries", "seed", [
    ["Acorn", "acorn", "#a9793a", "#6b7a34", "Jays bury acorns. The ones they forget can become oaks."],
    ["Pine cone", "cone", "#8b5a33", "#54331a", "Cones close when it is damp and open when it is dry."],
    ["Maple key", "key", "#c99a52", "#7f5a24", "It spins as it falls, so the wind can carry it farther."],
    ["Conker", "conker", "#7a3417", "#dcc79c", "It grows inside a green case with spikes."],
    ["Elderberries", "berries", "#3b2550", "#7b2f55", "Birds eat the berries and carry the seeds away."],
    ["Rose hip", "hip", "#d6402b", "#4d6b2c", "A rose hip is what is left when the petals drop."],
    ["Hazelnut", "hazel", "#b5803f", "#7ea04a", "Hazel flowers open in late winter, before the leaves."],
    ["Dandelion clock", "clock", "#efece0", "#7a8f52", "Each seed has its own tiny parachute."],
  ]),
  page(4, "Feathers", "feather", [
    ["Jay feather", "bar", "#4b86c6", "#1c2d4a", "The blue is not a dye. It comes from how the feather bends light."],
    ["Woodpecker feather", "spot", "#2b2a2e", "#f3efe6", "A woodpecker's strong tail props it up on the trunk."],
    ["Robin feather", "plain", "#d9713a", "#8a5b3b", "Robins sing in autumn and winter too."],
    ["Pheasant feather", "eye", "#b8793a", "#3d2413", "Its stripes make it hard to see in dry grass."],
    ["Owl feather", "fluff", "#c9a87a", "#6c4f30", "A soft fringe on the edge makes an owl's flight quiet."],
    ["Goldfinch feather", "tip", "#2c2620", "#f0bd2c", "Goldfinches pull seeds from prickly thistles."],
    ["Buzzard feather", "streak", "#8b6544", "#efe0c4", "Buzzards ride rising warm air to climb without flapping."],
    ["Quail feather", "wave", "#a98a62", "#4c3823", "Quail chicks can run about on the day they hatch."],
  ]),
  page(5, "Wings", "wing", [
    ["Brimstone", "broad", "#d9d957", "#8f9a2c", "With its wings shut it looks just like a leaf."],
    ["Swallowtail", "tail", "#f0d565", "#2b2a33", "Its caterpillar wears green with black bands."],
    ["Holly blue", "round", "#8fb0e6", "#3e5796", "Its caterpillars feed on holly and on ivy."],
    ["Comma", "comma", "#dd7f2d", "#5b2c12", "It has a small white comma under each hind wing."],
    ["Moon moth", "moon", "#a9dcb5", "#7b4f74", "Grown moon moths never eat. They live for about a week."],
    ["Hawk moth", "hawk", "#c9788c", "#5d6b3a", "Some hawk moths can hover in front of a flower."],
    ["Plume moth", "plume", "#f0ece4", "#a79f94", "Its wings are split into feathery plumes."],
    ["Dragonfly", "dragon", "#6fbfc4", "#22505b", "It can fly forward, backward and straight up."],
  ]),
]

export const FINDS: readonly Find[] = PAGES.flatMap((p) => p.finds)
