# Saxon Math lesson practice (preview)

This edition is a local preview. It is not in the catalog's `suggested` set, so no school is offered it.

The files in `source/` list lesson numbers and lesson titles of Saxon Math books, as references to places in those books. Each file's `source` names the public page the list was read from, and `crossCheck` a second public list it was compared with. No copy of a book was used. No problem, explanation or other text of a book is here. Math typography in titles is simplified, and a dollar sign is written as the word. AMP wrote the practice suggestions independently, from the titles alone.

Saxon Math is published by HMH Education Company, which holds the SAXON trademark. The name appears only to say which book a class follows. AMP is not affiliated with or endorsed by the publisher. No license is claimed for the titles. `source/PROVENANCE.toml` records that.

## Books and sources

| Book | Lessons | Investigations | List read from | Compared with |
| --- | ---: | ---: | --- | --- |
| Math K · homeschool, 1st edition | 112, 4 of them assessments | 0 | [Publisher's page, Internet Archive copy](https://web.archive.org/web/20021213191419/http://www.saxonhomeschool.com:80/math/item.do?item_toc=1-56577-017-X) | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX0KTOC.pdf) |
| Math 1 · homeschool, 1st edition | 130, 13 of them assessments | 0 | [Publisher's page, Internet Archive copy](https://web.archive.org/web/20040414122742/http://www.saxonhomeschool.com:80/math/item.do?item_toc=1-56577-018-8) | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX1TOC.pdf) |
| Math 2 · homeschool, 1st edition | 132 | 0 | [Publisher's page, Internet Archive copy](https://web.archive.org/web/20040313193428/http://www.saxonhomeschool.com:80/math/item.do?item_toc=1-56577-019-6) | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX2TOC.pdf) |
| Math 3 · homeschool, 1st edition | 140 | 0 | [Publisher's page, Internet Archive copy](https://web.archive.org/web/20040414123007/http://www.saxonhomeschool.com:80/math/item.do?item_toc=1-56577-020-X) | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX3TOC.pdf) |
| Math 5/4 · homeschool, 3rd edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX543eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-54/) |
| Math 6/5 · homeschool, 3rd edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX653eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-65/) |
| Math 7/6 · homeschool, 4th edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX764eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-76/) |
| Math 8/7 · homeschool, 3rd edition | 120 | 12 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAX873eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-87/) |
| Algebra 1/2 · 3rd edition | 123 | 0 | [Publisher's contents pages, a sample hosted by Exodus Books](https://www.exodusbooks.com/Samples/SAX/SAXA123eTOC.pdf) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-algebra-half/) |
| Intermediate 3 · school edition | 110 | 11 | [Publisher's contents pages, sample images on Christianbook](https://www.christianbook.com/saxon-math-intermediate-complete-homeschool-kit/stephen-hake/9780547625867/pd/625867) | [Lumos Learning lesson index](https://www.lumoslearning.com/llwp/resources/bookhub.html?bid=6150) |
| Intermediate 4 · school edition | 120 | 12 | [Publisher's contents pages, sample images on Christianbook](https://www.christianbook.com/saxon-math-intermediate-4-homeschool-kit/9780544130029/pd/4130029) | [Lumos Learning lesson index](https://www.lumoslearning.com/llwp/resources/bookhub.html?bid=6197) |
| Intermediate 5 · school edition | 120 | 12 | [Publisher's contents pages, sample images on Christianbook](https://www.christianbook.com/saxon-math-intermediate-5-homeschool-kit/9780544130203/pd/130200) | [Lumos Learning lesson index](https://www.lumoslearning.com/llwp/resources/bookhub.html?bid=6244) |
| Course 1 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-1) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-1/) |
| Course 2 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-2) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-2/) |
| Course 3 · school edition | 120 | 12 | [Nicole the Math Lady lesson index](https://nicolethemathlady.com/curriculum/saxon-math/course-3) | [My Math Assistant lesson index](https://www.mymathassistant.com/saxon-math-course-3/) |

The lists for the homeschool books come from the publisher's own contents pages: pages of its site kept by the Internet Archive, or contents pages it released as samples that a bookseller hosts. Math K also lists 25 meetings, which have no lesson number. They are left out. The Intermediate 3, 4 and 5 lists were read from the contents pages shown as sample images on a bookseller's product page. The Course 1, 2 and 3 lists come from a third-party lesson index, because no publisher contents page for them was found in public. They follow the first edition. Later printings were not compared. No list was checked against a book, so `inventoryVerified` stays false and each course tells the teacher which book to check.

Many books add an investigation after every tenth lesson. The tree groups each ten lessons with that investigation. A lesson the book titles only "Assessment" or "Reassessment" keeps its place in the tree and gets no practice.

## Coverage

In `targets/` each lesson maps to one or more arrays. The first element is an AMP skill ID. Any following IDs restrict practice to those problem types. `"range"` marks a title that does not settle a match: the lesson then borrows the first skill of the nearest earlier lesson, since a class on lesson 47 has met lessons 1 to 46. A missing row records a gap.

Every match is a candidate: a proposal made from the lesson title by an AI agent, read against the title by a second agent and sampled by a third. None was checked against the lesson itself. No human or publisher approval is implied. Each match is partial. A lesson with several topics in its title can have a target for some and not others. The teacher checks the skill against the lesson before saving.

| Book | Listed | Candidates | Range suggestions | Gaps |
| --- | ---: | ---: | ---: | ---: |
| Math K · homeschool, 1st edition | 108 | 83 | 2 | 23 |
| Math 1 · homeschool, 1st edition | 117 | 103 | 0 | 14 |
| Math 2 · homeschool, 1st edition | 132 | 117 | 0 | 15 |
| Math 3 · homeschool, 1st edition | 140 | 123 | 0 | 17 |
| Math 5/4 · homeschool, 3rd edition | 132 | 122 | 1 | 9 |
| Math 6/5 · homeschool, 3rd edition | 132 | 124 | 0 | 8 |
| Math 7/6 · homeschool, 4th edition | 132 | 130 | 0 | 2 |
| Math 8/7 · homeschool, 3rd edition | 132 | 125 | 0 | 7 |
| Algebra 1/2 · 3rd edition | 123 | 116 | 2 | 5 |
| Intermediate 3 · school edition | 121 | 109 | 2 | 10 |
| Intermediate 4 · school edition | 132 | 122 | 1 | 9 |
| Intermediate 5 · school edition | 132 | 123 | 2 | 7 |
| Course 1 · school edition | 132 | 131 | 0 | 1 |
| Course 2 · school edition | 132 | 127 | 0 | 5 |
| Course 3 · school edition | 132 | 126 | 2 | 4 |
| All 15 books | 1,929 | 1,781 | 12 | 136 |

### Lessons without a target

| Book | Location | Task needed to close the gap |
| --- | --- | --- |
| Math K · homeschool, 1st edition | Lesson 1 | Explore pattern blocks freely. The title names no task to practice. |
| Math K · homeschool, 1st edition | Lesson 2 | Explore pattern blocks freely. The title names no task to practice. |
| Math K · homeschool, 1st edition | Lesson 3 | Explore counters freely. The title names no task to practice. |
| Math K · homeschool, 1st edition | Lesson 4 | Explore counters freely. The title names no task to practice. |
| Math K · homeschool, 1st edition | Lesson 5 | Place a picture in the appropriate category of a one-picture-per-object pictograph. |
| Math K · homeschool, 1st edition | Lesson 22 | Describe and identify a shape piece using its shape, color, and size together. |
| Math K · homeschool, 1st edition | Lesson 27 | Build a categorical graph by placing each object in its appropriate category. |
| Math K · homeschool, 1st edition | Lesson 29 | Identify first, second, third, and fourth positions in an ordered row. |
| Math K · homeschool, 1st edition | Lesson 32 | Describe and identify a shape piece using its shape, color, and size together. |
| Math K · homeschool, 1st edition | Lesson 36 | Identify first, second, third, and fourth positions in an ordered row. |
| Math K · homeschool, 1st edition | Lesson 40 | Identify pieces by shape, color, and size and select the missing piece in an attribute matrix. |
| Math K · homeschool, 1st edition | Lesson 41 | Place a tag in the appropriate category of a one-tag-per-response pictograph. |
| Math K · homeschool, 1st edition | Lesson 45 | Identify first, second, third, and fourth positions in an ordered row. |
| Math K · homeschool, 1st edition | Lesson 50 | Place a tag in the appropriate category of a one-tag-per-response pictograph. |
| Math K · homeschool, 1st edition | Lesson 52 | Identify pieces by color and shape and select the missing piece in an attribute matrix. |
| Math K · homeschool, 1st edition | Lesson 57 | Build a categorical graph by placing each object in its appropriate category. |
| Math K · homeschool, 1st edition | Lesson 66 | Identify a one-cup measuring cup and use it to measure ingredients for a recipe. |
| Math K · homeschool, 1st edition | Lesson 67 | Recognize full, half-full, and empty containers and identify a one-quart container. |
| Math K · homeschool, 1st edition | Lesson 70 | Identify an object's ordinal position in an ordered row. |
| Math K · homeschool, 1st edition | Lesson 71 | Place a picture in the appropriate category of a one-picture-per-object pictograph. |
| Math K · homeschool, 1st edition | Lesson 74 | Describe and identify a shape piece using its size, color, and shape together. |
| Math K · homeschool, 1st edition | Lesson 77 | Build a categorical graph by placing each object in its appropriate category. |
| Math K · homeschool, 1st edition | Lesson 110 | Place a tag in the appropriate category of a one-tag-per-response pictograph. |
| Math 1 · homeschool, 1st edition | Lesson 1 | Identify today's date on a calendar. |
| Math 1 · homeschool, 1st edition | Lesson 35 | Distinguish morning, afternoon, evening, and night from familiar daily activities. |
| Math 1 · homeschool, 1st edition | Lesson 39 | Weigh an object on a balance by counting the nonstandard units that balance it. |
| Math 1 · homeschool, 1st edition | Lesson 47 | Continue a counting sequence by twos. |
| Math 1 · homeschool, 1st edition | Lesson 63 | Read and write number words from zero through ten. |
| Math 1 · homeschool, 1st edition | Lesson 65 | Recognize and name winter as a season. |
| Math 1 · homeschool, 1st edition | Lesson 69 | Construct a graph showing the number of each pattern block used to cover a design. |
| Math 1 · homeschool, 1st edition | Lesson 72 | Use a ruler as a straightedge to draw a line segment. |
| Math 1 · homeschool, 1st edition | Lesson 74 | Add two-digit numbers without regrouping using dimes and pennies. |
| Math 1 · homeschool, 1st edition | Lesson 75 | Add two-digit numbers without regrouping using dimes and pennies. |
| Math 1 · homeschool, 1st edition | Lesson 104 | Recognize a dozen as twelve objects and half a dozen as six objects. |
| Math 1 · homeschool, 1st edition | Lesson 109 | Identify quart, gallon, and liter measures and estimate and measure container capacity in cups. |
| Math 1 · homeschool, 1st edition | Lesson 115 | Recognize and name spring as a season. |
| Math 1 · homeschool, 1st edition | Lesson 129 | Recognize and name summer as a season. |
| Math 2 · homeschool, 1st edition | Lesson 14 | Identify and name ordinal positions from first through twelfth. |
| Math 2 · homeschool, 1st edition | Lesson 15 | Identify the days of the week and distinguish weekdays from weekend days. |
| Math 2 · homeschool, 1st edition | Lesson 30 | Compare attribute blocks and identify pairs that differ in exactly one attribute. |
| Math 2 · homeschool, 1st edition | Lesson 32 | Identify horizontal, vertical, and oblique lines. |
| Math 2 · homeschool, 1st edition | Lesson 40 | Compare attribute blocks and identify pairs that share exactly one attribute. |
| Math 2 · homeschool, 1st edition | Lesson 43 | Exchange ten pennies for one dime and one dime for ten pennies. |
| Math 2 · homeschool, 1st edition | Lesson 55 | Draw straight lines with a ruler and construct a labeled number line. |
| Math 2 · homeschool, 1st edition | Lesson 59 | Identify cup and spoon measures, including half measures, and read ingredient quantities in a recipe. |
| Math 2 · homeschool, 1st edition | Lesson 61 | Sort objects into overlapping circles and read a simple Venn diagram. |
| Math 2 · homeschool, 1st edition | Lesson 62 | Read a recipe and measure its ingredients with measuring cups and spoons. |
| Math 2 · homeschool, 1st edition | Lesson 70 | Recognize and create figures with the same shape at different sizes without coordinate rules or scale-factor calculations. |
| Math 2 · homeschool, 1st edition | Lesson 80 | Draw overlapping geometric shapes to create a design. |
| Math 2 · homeschool, 1st edition | Lesson 94 | Measure height and record the result in feet and inches. |
| Math 2 · homeschool, 1st edition | Lesson 112 | Read a scale and measure weight in pounds. |
| Math 2 · homeschool, 1st edition | Lesson 127 | Write a calendar date using digits for the month, day, and year. |
| Math 3 · homeschool, 1st edition | Lesson 2 | Construct a bar graph from categorical data. |
| Math 3 · homeschool, 1st edition | Lesson 10 | Determine the value of a pattern block relative to a chosen unit block. |
| Math 3 · homeschool, 1st edition | Lesson 20 | Determine relative pattern-block values and build a design with a specified total value. |
| Math 3 · homeschool, 1st edition | Lesson 35 | Use a centimeter ruler to draw line segments congruent to a given segment. |
| Math 3 · homeschool, 1st edition | Lesson 43 | Classify line segments as horizontal, vertical, or oblique. |
| Math 3 · homeschool, 1st edition | Lesson 51 | Construct a graph with a scale that counts by tens. |
| Math 3 · homeschool, 1st edition | Lesson 57 | Construct a pictograph from data, using a picture key. |
| Math 3 · homeschool, 1st edition | Lesson 60 | Use a map's symbols and key to locate information. |
| Math 3 · homeschool, 1st edition | Lesson 63 | Read recipe quantities and measure ingredients with cups, tablespoons, and teaspoons. |
| Math 3 · homeschool, 1st edition | Lesson 66 | Follow a recipe and measure the specified ingredient amounts. |
| Math 3 · homeschool, 1st edition | Lesson 73 | Write number names for whole numbers through 100. |
| Math 3 · homeschool, 1st edition | Lesson 76 | Plot data points and connect them in order to construct a line graph. |
| Math 3 · homeschool, 1st edition | Lesson 79 | Find the nonnegative square root of a perfect-square whole number. |
| Math 3 · homeschool, 1st edition | Lesson 83 | Identify the number of days in each month and in a year. |
| Math 3 · homeschool, 1st edition | Lesson 90 | Use compass directions to describe locations on a map. |
| Math 3 · homeschool, 1st edition | Lesson 100 | Measure growth over time and record the measurements on a line graph. |
| Math 3 · homeschool, 1st edition | Lesson 131 | Express clock times as a number of minutes before the next hour. |
| Math 5/4 · homeschool, 3rd edition | Lesson 5 | Read and write ordinal numbers and identify the months of the year. |
| Math 5/4 · homeschool, 3rd edition | Lesson 12 | Find the missing minuend, subtrahend, or difference in a basic whole-number subtraction equation. |
| Math 5/4 · homeschool, 3rd edition | Lesson 24 | Find a missing number in an addition or subtraction equation with multi-digit whole numbers. |
| Math 5/4 · homeschool, 3rd edition | Lesson 36 | Express coin values and amounts of cents as fractions of one dollar. |
| Math 5/4 · homeschool, 3rd edition | Lesson 82 | Determine which shapes tile a plane without gaps or overlaps and complete tessellations. |
| Math 5/4 · homeschool, 3rd edition | Lesson 100 | Construct three-dimensional geometric models from nets or edges and vertices. |
| Math 5/4 · homeschool, 3rd edition | Lesson 101 | Read rows and columns of schedules and tables to find times and answer timetable questions. |
| Math 5/4 · homeschool, 3rd edition | Lesson 111 | Estimate the area of an irregular figure by counting whole and partial grid squares. |
| Math 5/4 · homeschool, 3rd edition | Lesson 120 | Add and subtract mixed numbers with unlike denominators, including regrouping. |
| Math 6/5 · homeschool, 3rd edition | Lesson 14 | Find a missing minuend or subtrahend in a subtraction equation. |
| Math 6/5 · homeschool, 3rd edition | Lesson 61 | Name geometric figures using labeled points and standard letter notation. |
| Math 6/5 · homeschool, 3rd edition | Lesson 89 | Find the nonnegative square root of a perfect-square whole number. |
| Math 6/5 · homeschool, 3rd edition | Lesson 93 | Read and compare two data sets in a double bar graph. |
| Math 6/5 · homeschool, 3rd edition | Lesson 95 | Find reciprocals of nonzero whole numbers and fractions. |
| Math 6/5 · homeschool, 3rd edition | Lesson 101 | Round a mixed number to the nearest whole number. |
| Math 6/5 · homeschool, 3rd edition | Lesson 114 | Determine whether an elementary word problem has no solution or several solutions. |
| Math 6/5 · homeschool, 3rd edition | Investigation 12 | Identify and construct tessellations that cover a plane without gaps or overlaps. |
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
| Intermediate 3 · school edition | Lesson 1 | Read calendars, identify months and dates, and determine the lengths of months and years. |
| Intermediate 3 · school edition | Lesson 29 | Relate fractional parts of a dollar to coins and cent amounts. |
| Intermediate 3 · school edition | Lesson 31 | Write and follow precise, ordered directions for a route or construction. |
| Intermediate 3 · school edition | Lesson 98 | Estimate the number of objects from their total weight or mass and the weight or mass of a sample. |
| Intermediate 3 · school edition | Lesson 99 | Determine whether rounding produces an overestimate or underestimate and explain its effect on the result. |
| Intermediate 3 · school edition | Lesson 105 | Sort objects by their attributes into labeled, possibly overlapping regions of a diagram. |
| Intermediate 3 · school edition | Lesson 106 | Estimate an irregular region's area by counting whole squares and combining partial squares on a grid. |
| Intermediate 3 · school edition | Lesson 107 | Copy a drawing onto a larger square grid while preserving its proportions. |
| Intermediate 3 · school edition | Lesson 108 | Estimate an irregular region's area by counting whole squares and combining partial squares on a grid. |
| Intermediate 3 · school edition | Investigation 4 | Use a simple map scale to find a real distance from a length measured on the map. |
| Intermediate 4 · school edition | Lesson 5 | Read and write ordinal numbers and identify and order the months of the year. |
| Intermediate 4 · school edition | Lesson 12 | Find the missing minuend or subtrahend in a subtraction equation. |
| Intermediate 4 · school edition | Lesson 36 | Name coins as fractions of a dollar, such as a quarter as 1/4 and a dime as 1/10, and find those fractions of one dollar. |
| Intermediate 4 · school edition | Lesson 82 | Identify and construct tessellations that cover a plane without gaps or overlaps. |
| Intermediate 4 · school edition | Lesson 99 | Construct prisms from nets or by assembling their faces, edges, and vertices. |
| Intermediate 4 · school edition | Lesson 100 | Construct pyramids from nets or by assembling their faces, edges, and vertices. |
| Intermediate 4 · school edition | Lesson 101 | Read tables and timetables to locate information and solve scheduling problems. |
| Intermediate 4 · school edition | Lesson 111 | Estimate perimeter, area, and volume using benchmarks, unit lengths, unit squares, and unit cubes. |
| Intermediate 4 · school edition | Lesson 120 | Add and subtract mixed numbers with unlike denominators, including regrouping. |
| Intermediate 5 · school edition | Lesson 14 | Find a missing minuend or subtrahend in a subtraction equation. |
| Intermediate 5 · school edition | Lesson 61 | Name points, lines, segments, angles, and polygons using letter labels. |
| Intermediate 5 · school edition | Lesson 93 | Read and compare two data sets displayed on a double bar graph or double line graph. |
| Intermediate 5 · school edition | Lesson 95 | Find the reciprocal of a nonzero fraction, whole number, or mixed number. |
| Intermediate 5 · school edition | Lesson 100 | Simplify a decimal by dropping trailing zeros. |
| Intermediate 5 · school edition | Lesson 101 | Round mixed numbers to the nearest whole number. |
| Intermediate 5 · school edition | Investigation 12 | Identify and construct tessellations that cover the plane without gaps or overlaps. |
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
