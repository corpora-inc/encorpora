# Illustrated mathematics courses

Precalculus, Financial Algebra, Discrete Mathematics and Advanced Quantitative Reasoning pair a student book with a teacher edition. Each unit introduces an investigation. Students compare representations, solve problems and return to the investigation with evidence. Financial Algebra and Discrete Mathematics support either semester order.

## Build the review library

Use the AMP Node environment with its dependencies and Playwright Chromium installed. The builder also needs Python 3.9 or later and the Poppler utilities `pdfinfo` and `pdftotext` on the executable path. Run from `amp` with an output directory outside the checkout.

```sh
uni exec -- node --import tsx --test scripts/course-library/*.test.mjs
uni exec -- node --import tsx scripts/course-library/build.mjs "$HOME/Documents/Mathematics"
```

Open `index.html` locally or unpack `educator-library.zip`. Course files work offline. Links to related AMP practice and films need a connection. Print the PDFs at actual size on US Letter, double-sided with the binding on the long edge. Inspect a bound proof before ordering a production run.

Use `student-books.zip` for independent work. The teacher edition follows the same page sequence, then adds teaching notes, reasoning, scoring guidance and sample investigations. The assessment builder contains keys. Share its printed questions or student PDF with learners. All manuscript sources are public, so use fresh problems for secure exams.

- Mixed practice supports self-assessment, worked solutions and a retry queue. A learner can see the lesson and earlier prompts when a question uses their context. Scores do not flow to an AMP classroom.
- The QTI 2.1 archives use constructed responses with human scoring. Each unit test references the same questions as its printed assessment. Test import, accessibility, scoring and grade return in the target system before classroom deployment.
- Each educator workshop pairs an independent case study with a two-hour facilitation plan. Use the sample student work to rehearse diagnosis, feedback and an independent transfer check.
- The video audit lists links in the AMP manifest. A standard may inherit a film through a related skill. Confirm coverage against each part of the standard. The recording plan supplies the example, diagram description and practice prompts for each course lesson. It does not generate recordings.

## Edit a lesson

Edit the course JSON and the corresponding entry in `<course>-figures.json`. A lesson title identifies a figure within one course. Include a text description and caption for its static SVG. Practice and assessment rows contain the prompt, answer and reasoning in that order. Keep assessment questions independent so teachers can select individual items. Update the unit links in `scripts/course-library/edition.mjs` when the sequence changes.

The builder validates the manuscript, checks four screen widths and print bounds, inspects PDF text and page counts, and reads back assessment links and prompts. Review the mathematics, diagram accuracy, standards alignment and pacing separately. These materials are editorial editions for review.
