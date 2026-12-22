# Management commands

They translate, romanize, label and import Corpán's phrases. `python3 manage.py <command> --help` lists a command's options. A command that calls a model works on thousands of rows and costs money, so each new one should follow the same habits. `refine_punjabi.py` is the example to copy.

- **Dry run.** Anything that changes data takes `--dry-run` and prints what it would change. Try `--dry-run --limit 10` first, then `--limit 100` for real.
- **Batches.** Send many entries in one model call and get a typed list back (`llm.get_data_completion(messages, ResponseModel)`). One call per entry is far slower and dearer.
- **Parallel work.** Use `multiprocessing.Pool`. Call `close_old_connections()` first in each worker.
- **Bulk database work.** `filter(entry_id__in=...)`, `bulk_update`, `bulk_create`. No query inside a loop over entries.
- **Failures.** Log the batch number and the error, go on with the next batch, and never skip silently.
- **Output.** At the start, the number of entries and batches, the provider and the processes. For each batch, its number, size and rate. At the end, the totals. Nothing else.
- **Simple data.** Pass an entry's id and text, and look the rest up where it is needed.
