# Evidence for mixed practice

The [Florida course description](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf) defines the content. It gives no item frequencies. The selection weights are editorial. A small adjustment uses six released [OCR Further Mathematics A, Discrete Mathematics Y544](https://www.ocr.org.uk/qualifications/as-a-level-gce/further-mathematics-a-h235-h245-from-2017/assessment/) papers. These are British exams with a different syllabus. The adjustment estimates neither Florida test frequency nor student difficulty.

## What the papers measure

The [part ledger](assessment.tsv) records each separately marked part once, with the PDF page, the principal operation and its full mark value. A dash means the part contributes no weight. For example, counting feasible plans can inform a discrete optimization skill. Pivoting a simplex tableau cannot. A single mark allocation covering several operations is excluded when the contribution cannot be separated. The tags are judgments about mathematical overlap. A shared operation can differ in complexity, representation and response format.

| Topic | 2019 | 2021 | 2022 | 2023 | 2024 | 2025 | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Graph structure | 8 | 18 | 17 | 8 | 4 | 9 | 64 |
| Weighted networks and tours | 14 | 8 | 8 | 14 | 18 | 8 | 70 |
| Project scheduling | 4 | 0 | 9 | 7 | 16 | 14 | 50 |
| Counting and existence | 3 | 5 | 8 | 10 | 3 | 3 | 32 |
| Sorting and algorithm cost | 12 | 10 | 4 | 12 | 0 | 8 | 46 |
| Linear programming | 21 | 11 | 15 | 12 | 25 | 13 | 97 |
| Strategic games | 13 | 12 | 12 | 12 | 9 | 17 | 75 |
| Sets and inclusion-exclusion | 0 | 3 | 2 | 0 | 0 | 3 | 8 |
| Packing | 0 | 8 | 0 | 0 | 0 | 0 | 8 |
| All | 75 | 75 | 75 | 75 | 75 | 75 | 450 |

## How a mark changes practice

Of the 450 marks, 64 inform 12 skills. For each skill in the discrete portion of the advanced models objective, start with one unit and add the mean matching marks per paper, including years with zero. A skill with twelve marks receives three units. Normalize these weights to sum to seven, preserving the original total when all skills are eligible. The baseline keeps fair division, elections and proof in the mix. Existing probability skills retain their own objective. Eligibility, recent attempts, difficulty, readiness and review needs also affect a particular draw. The adjustment cannot predict how many questions a student will see.

[Selection weights](../../src/curriculum/selection.ts) and the [regression test](../../tests/discrete-depth.test.ts) use the same skill identifiers as the ledger.

## Source papers

- 2019 [June paper](https://www.ocr.org.uk/Images/621172-question-paper-discrete-mathematics.pdf)
- 2021 [October paper](https://www.ocr.org.uk/Images/666978-question-paper-discrete-mathematics.pdf)
- 2022 [paper](https://www.ocr.org.uk/Images/676820-question-paper-discrete-mathematics.pdf) and [mark scheme](https://www.ocr.org.uk/Images/676988-mark-scheme-discrete-mathematics.pdf)
- 2023 [paper](https://www.ocr.org.uk/Images/703841-question-paper-discrete-mathematics.pdf) and [mark scheme](https://www.ocr.org.uk/Images/703997-mark-scheme-discrete-mathematics.pdf)
- 2024 [paper](https://www.ocr.org.uk/Images/726630-question-paper-discrete-mathematics.pdf) and [mark scheme](https://www.ocr.org.uk/Images/726785-mark-scheme-discrete-mathematics.pdf)
- 2025 [paper](https://www.ocr.org.uk/Images/752305-question-paper-discrete-mathematics.pdf) and [mark scheme](https://www.ocr.org.uk/Images/752459-mark-scheme-discrete-mathematics.pdf)
