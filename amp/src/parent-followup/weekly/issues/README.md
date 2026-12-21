# AMP Weekly's issues

One file per issue, named for its day: `2026-01-06.json`. Adding it and merging
ships the issue. No code changes. Everything here is public, so an email
address in an issue is refused.

1. Write `<date>.json`. `SAMPLE_ISSUE` in `scripts/weekly-previews.ts` shows
   every part; `weeklyIssueSchema` in `../issue.ts` says what each is and how
   long it may be. `send_at` is New York time.
2. Put the picture at `amp/public/email/weekly/<date>/<file>`: PNG or JPEG,
   1200 px wide or more, under 1 MB.
3. Look at every copy a reader can get, before you open the pull request:
   `npx tsx scripts/render-emails.ts <dir> weekly-<date>- --shots`.
4. Merge it so that it is live before its time. An issue that is not live
   within 6 hours of its time is not sent.
5. Once it has begun, do not rename or re-date it. A new date is a new issue,
   and everyone would get it again.

Our own links need no campaign label: the mail adds `utm_campaign=weekly-<date>`.
How it is sent, stopped and counted: `docs/weekly-mail.md`.
