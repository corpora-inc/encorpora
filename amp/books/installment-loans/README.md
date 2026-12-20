# Installment loans

This Financial Algebra chapter uses percent and decimal arithmetic to explain a fixed monthly payment. The student models principal and interest, checks a payment record and derives a balance rule. The teacher edition includes the same learner pages, followed by a lesson plan, prompts for common errors, an assessment rubric and worked solutions. The chapter assumes interest charged monthly on the opening balance, payments at month end and no fees.

## Produce a paired proof

From the AMP directory with dependencies installed, use Playwright Chromium and Poppler (`pdfinfo` and `pdftotext`).

```sh
for edition in student teacher; do
  uni exec -- npx tsx scripts/publish-book.ts --book installment-loans --edition "$edition"
done
```

Review each edition in `artifacts/books/installment-loans/{student,teacher}/`. Each directory contains an HTML proof, a Letter PDF, extracted text, page samples and a validation report. Print at actual size. This chapter is available in the print tool only.

Use the same commands with `--book balance-and-change` to build an algebra pair. Without the edition flag, the publisher retains the manuscript order, including keys. When choosing custom output paths, use separate directories for the two editions.

## Author another chapter

Use the shared MathBook schema. Put tasks on learner pages and answer keys on solutions pages. Put teacher notes on guide pages without tasks. A guide with an entry task belongs to both editions. The teacher edition collects guides and keys after the learner pages so task numbers and learner page references agree across the pair. Check references in running prose after pagination, particularly when adapting books that include guides before the first lesson. Review worked mathematics and printed proofs independently of automated checks.
