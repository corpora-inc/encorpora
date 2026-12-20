# First-edition lesson practice

The English course and unit indexes in `source/` identify lessons in [IM® K–12 Math](https://im.kendallhunt.com/) by Illustrative Mathematics® (first edition, © 2019–2021). The [licensing information](https://illustrativemathematics.org/licensing-information/) identifies this edition as [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Grades 6–8 were developed by [Open Up Resources](https://openupresources.org/math-curriculum/) and authored by Illustrative Mathematics, © 2017–2019 Open Up Resources, with updates © 2019 Illustrative Mathematics. The source indexes retain the author's unit and lesson titles, simplify math typography and omit page furniture. AMP created the practice suggestions independently.

Each course has a path at Kendall Hunt. Each unit lists the lesson numbers linked from its teacher index. The inventory includes optional lessons and separate accelerated and support courses. It excludes assessments, centers outside the lesson sequence and standalone modeling prompts. To check the inventory, follow each course's teacher unit links, count distinct numbered preparation links per unit and compare with `lesson-counts.json`. Algebra 1 Supports omits lessons 6–8 in unit 1 and lesson 13 in unit 6.

In `targets.json` each lesson maps to one or more arrays. The first element is an AMP skill ID. Any following IDs restrict practice to those problem types. A missing row records a gap. Candidate rows reflect an editorial reading of the index. Only lessons checked against their linked preparation page and assigned problem types have entries in `review.ts`. A partial match practices part of the goal. The teacher supplies the remaining discussion, modeling or task. The compiler adds related skills and prerequisite practice separately.

## Coverage audit

The 2,123 numbered lessons include 87 task matches checked by an AI agent against lesson objectives and AMP problem types, 2,006 candidate matches and 30 gaps. `reviewed` denotes that automated comparison. No human or publisher approval is implied. A standards reference on a checked entry identifies one relevant objective. The compiler also supplies standards associated with the AMP skill, which may be broader. Practice stays in preview while any lessons lack review.

The teacher index numbers each Center Day as a lesson. Its center number and lesson number can differ. Of 46 numbered Center Days, 45 have practice suggestions tied to the stated math goal. For example, [grade 1, unit 7, lesson 17](https://im.kendallhunt.com/k5/teachers/grade-1/unit-7/lesson-17/preparation.html) is Center Day 3. The goals cover arithmetic and shapes even though that unit also teaches time. Scheduling details such as warm-up minutes have no separate lesson ID.

### Lessons without a target

Numbers below are unit.lesson. A range after the dot spans lessons in one unit. Each location links to its preparation page through the corresponding node's `source` field.

| Locations | Task needed to close the gap |
|---|---|
| Kindergarten 1.1–5, 8.8–9 | Explore physical tools and discuss mathematical questions about the classroom and community. |
| Grade 1 5.4 | Add within 100 without making a new ten. The current two-digit generator mixes regrouping and non-regrouping. |
| Grade 3 6.16, grade 4 9.11–12 | Design and test a game, compose a classification puzzle with multiple valid answers or construct a sequence of questions for a number talk. |
| Grade 6 2.17 and 9.1, grade 7 9.6, accelerated 6 2.25 and 9.1, accelerated 7 9.8 | Specify assumptions and justify an order-of-magnitude estimate with incomplete information. |
| Grade 6 9.6, accelerated 6 9.9 | Allocate representatives and critique how grouping changes the outcome. |
| Algebra 1 1.6–9, Algebra 1 Supports 5.19 | Use spreadsheet cell references and fill patterns, graph with technology or choose a viewing window. |
| Algebra 1 7.19 | Derive the quadratic formula by completing the square with symbolic coefficients. |
| Geometry 1.1, 2.5, 4.11 | Transfer distances with a compass, prove the segment congruence criterion or approximate π with inscribed polygons. |
| Algebra 2 2.2, 3.15 | Build a polynomial investment model or identify what information would recover complex factors from their product. |
