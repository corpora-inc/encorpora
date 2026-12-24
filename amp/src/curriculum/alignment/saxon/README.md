# Saxon Math lesson practice (preview)

This edition is a local preview. It is not in the catalog's `suggested` set, so no school is offered it.

The files in `source/` list lesson numbers and lesson titles of Saxon Math books, as references to places in those books. Each file's `source` names the public page the list was read from, and `crossCheck` a second public list it was compared with. No copy of a book was used. No problem, explanation or other text of a book is here. Math typography in titles is simplified. AMP wrote the practice suggestions independently, from the titles alone.

Saxon Math is published by HMH Education Company, which holds the SAXON trademark. The name appears only to say which book a class follows. AMP is not affiliated with or endorsed by the publisher. No license is claimed for the titles. `source/PROVENANCE.toml` records that.

## Books and sources

| Book | Lessons | Investigations | List read from | Compared with |
| --- | ---: | ---: | --- | --- |
| Math 7/6 · homeschool, 4th edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX764eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-76/) |
| Math 8/7 · homeschool, 3rd edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX873eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-87/) |
| Algebra 1/2 · 3rd edition | 123 | 0 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAXA123eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-algebra-half/) |
| Course 1 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-1) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-1/) |
| Course 2 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-2) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-2/) |
| Course 3 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-3) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-3/) |

The homeschool lists come from the contents pages the publisher released as samples, hosted by a bookseller. The Course 1, 2 and 3 lists come from a third-party lesson index, because no publisher contents page for them was found in public. They follow the first edition. Later printings were not compared, so `inventoryVerified` stays false and each course tells the teacher which book to check.

Most books add an investigation after every tenth lesson. The tree groups each ten lessons with that investigation. Algebra 1/2 has none.

## Coverage

In `targets/` each lesson maps to one or more arrays. The first element is an AMP skill ID. Any following IDs restrict practice to those problem types. `"range"` marks a title that does not settle a match: the lesson then borrows the first skill of the nearest earlier lesson, since a class on lesson 47 has met lessons 1 to 46. A missing row records a gap.

Every match is a candidate: a proposal made from the lesson title by an AI agent, read against the title by a second agent and sampled by a third. None was checked against the lesson itself. No human or publisher approval is implied. Each match is partial. A lesson with several topics in its title can have a target for some and not others. The teacher checks the skill against the lesson before saving.

| Book | Listed | Candidates | Range suggestions | Gaps |
| --- | ---: | ---: | ---: | ---: |
| Math 7/6 · homeschool, 4th edition | 132 | 130 | 0 | 2 |
| Math 8/7 · homeschool, 3rd edition | 132 | 125 | 0 | 7 |
| Algebra 1/2 · 3rd edition | 123 | 116 | 2 | 5 |
| Course 1 · school edition | 132 | 131 | 0 | 1 |
| Course 2 · school edition | 132 | 127 | 0 | 5 |
| Course 3 · school edition | 132 | 126 | 2 | 4 |
| All 6 books | 783 | 755 | 4 | 24 |

### Lessons without a target

| Book | Location | Task needed to close the gap |
| --- | --- | --- |
| Math 7/6 · homeschool, 4th edition | Lesson 118 | Estimate an irregular region's area by counting whole and partial grid squares. |
| Math 7/6 · homeschool, 4th edition | Investigation 12 | Identify the five Platonic solids and compare their regular faces, edges, and vertices. |
| Math 8/7 · homeschool, 3rd edition | Lesson 56 | Subtract mixed measures that need regrouping, such as feet and inches. |
| Math 8/7 · homeschool, 3rd edition | Lesson 79 | Decide whether a problem gives enough information, and compare two quantities without computing both. |
| Math 8/7 · homeschool, 3rd edition | Lesson 89 | Count a polygon's diagonals and find the sums of its interior and exterior angles. |
| Math 8/7 · homeschool, 3rd edition | Lesson 115 | Convert among metric units of volume, capacity, and mass, including cubic centimeters and milliliters. |
| Math 8/7 · homeschool, 3rd edition | Lesson 118 | Copy an angle and a triangle with a compass and straightedge. |
| Math 8/7 · homeschool, 3rd edition | Lesson 119 | Explain why division by zero is undefined. |
| Math 8/7 · homeschool, 3rd edition | Investigation 2 | Draw circles and copy a segment with a compass and straightedge. |
| Algebra 1/2 · 3rd edition | Lesson 64 | Find the area and perimeter of a semicircle, including its straight diameter. |
| Algebra 1/2 · 3rd edition | Lesson 71 | Evaluate whole-number powers and exact roots of fractions. |
| Algebra 1/2 · 3rd edition | Lesson 74 | Insert parentheses to make a stated value and reorder an addition. |
| Algebra 1/2 · 3rd edition | Lesson 89 | Apply trichotomy and negate a comparison statement. |
| Algebra 1/2 · 3rd edition | Lesson 107 | Read and write Roman numerals. |
| Course 1 · school edition | Lesson 118 | Estimate the area of an irregular region by counting whole grid squares and combining partial squares. |
| Course 2 · school edition | Lesson 79 | Estimate the area of an irregular region by combining whole and partial grid squares. |
| Course 2 · school edition | Lesson 89 | Use polygon diagonals to determine interior-angle sums and calculate interior and exterior angles of polygons. |
| Course 2 · school edition | Lesson 117 | Copy a geometric figure by transferring its side lengths and angles with a compass and straightedge. |
| Course 2 · school edition | Lesson 118 | Explain why division by zero is undefined and distinguish it from zero divided by a nonzero number. |
| Course 2 · school edition | Investigation 12 | Identify and construct the five Platonic solids and compare their faces, edges, and vertices. |
| Course 3 · school edition | Lesson 114 | Calculate areas by interpreting a line segment sweeping across a region. |
| Course 3 · school edition | Lesson 115 | Order a triangle's sides by their opposite angles, or its angles by their opposite sides. |
| Course 3 · school edition | Lesson 116 | Distinguish zero divided by a nonzero number from undefined division by zero, and explain why division by zero is undefined. |
| Course 3 · school edition | Investigation 4 | Draw two-dimensional representations of geometric solids, including visible and hidden edges. |

## See it locally

Follow the [AMP setup](../../../../README.md) with a school database and development authentication, and set `AMP_CURRICULUM_PREVIEW=1`. The class curriculum picker then lists Saxon Math. `npm run audit:curriculum -- --edition saxon-math` prints the counts above.

## Before release

Adding `saxon-math` to `suggested` in `../catalog.ts` releases it. Before that: a decision to release, a check of each course's list against the book a class holds, and a teacher's read of the matches for the books in use.
