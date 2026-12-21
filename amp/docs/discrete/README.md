# Discrete mathematics in AMP

A learner can enter through any available skill. The [Florida Discrete Mathematics Honors description](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf) gives 37 mathematics benchmarks. The [crosswalk](../../src/curriculum/florida/discrete.ts) points to related practice and identifies what a learner must demonstrate separately. It reuses identifiers shared with other courses. A benchmark is a learning goal, not a required position in a sequence.

## Choose evidence

| Reasoning to observe | Prompt and scoring examples |
| --- | --- |
| Draw a graph, defend a schedule, compare networks or explain an election | [Networks and collective decisions](networks.md) |
| Translate, negate, find counterexamples and prove | [Logic](logic.md) |
| Construct sets, analyze relations and count outcomes | [Sets and counting](sets.md) |
| Define constraints, compare rules, model changes and explain symmetry | [Models](models.md) |

Use ordinary mixed practice for retrieval and short responses. A learner can select the steps of a proof correctly without being able to construct one independently. Use the written task to assess that distinction. Each file separates student prompts from teacher reasoning and evaluation criteria. A correct numeric or coded answer awards evidence for its skill. It does not certify the whole benchmark. [Assessment evidence](assessment.md) explains the limited use of public exam marks.

## Follow a gap

A shortest trip and a minimum spanning tree optimize different quantities. Test whether a learner can sum a route and recognize a cycle separately. If the learner cannot recognize a cycle, ask which stops are already connected. If tracing links is the difficulty, ask for the endpoints of one link, then count pairs containing one name. This branch reaches category counts, sorting and counting objects. The other branch can revisit addition. A correct route alone gives no evidence that the learner can avoid cycles.

The [skill catalog](../../src/curriculum/catalog.ts) supplies prerequisites. [Related links](../../src/curriculum/connections.ts) show useful comparisons without imposing additional barriers. Extension skills have entry levels for selection. Earned work counts toward coverage without increasing the number of skills required for a grade. A selected skill can be tested through the existing focus mechanism. The discrete bank supplies no prescribed unit order.

## Beyond the Florida description

[North Carolina](https://www.dpi.nc.gov/documents/files/2019-ncscos-discrete-math/open) DCS.GT.2.2 asks students to compare tour algorithms. DCS.GT.2.4 calls for both Prim and Kruskal. Computing one minimum cost does not establish both procedures. [Virginia](https://www.doe.virginia.gov/home/showpublisheddocument/53455/638470379160900000) DM.CM.1 includes algorithm comparisons, DM.SNT.3 connects patterns in Pascal’s triangle, and DM.LR.4 includes proof by induction. Try [Prim’s algorithm](https://amp.corpora.inc/pathways?lesson=fd-prim-cut) and [tour comparisons](https://amp.corpora.inc/pathways?lesson=fd-tour-gap). The tour table separates the first three links from the return link. Trace the route in the order shown and check whether a different first move saves distance. The [extension tasks](extensions.md) probe these differences. They carry no Florida assessment weight. These comparisons cover selected topics from each state.

## Check the practice bank

With the AMP development dependencies and Python 3 installed, run `node --import tsx --test tests/discrete-depth.test.ts` from the AMP directory. The test checks the identifiers, replays a sample of generated questions, reconstructs answers from student-visible data, compares worked examples, and exercises the mixed selector using simulated evidence. Seeded checks sample a generator. They cannot establish the quality of every possible instance or how real students will respond.
