# AMP Weekly

The Tuesday letter to everyone who made an AMP account and kept email on. The
follow-up job (`npm run parent:followup`, every minute) queues an issue at its
time and sends it a few copies a minute (`src/parent-followup/weekly/`). It is
**off by default**.

## An issue

An issue is one file, `src/parent-followup/weekly/issues/<date>.json`, and one
picture in `public/email/weekly/<date>/`, reviewed in a pull request. No code
changes from week to week: [how to write one](../src/parent-followup/weekly/issues/README.md).
The mail around it (`weekly/mail.ts`) is the same every week: greeting, lead
story, picture, links, the reader's next step, a line on education funds for
an account with a program, the question and the footer. How many problems a
child has answered is written only while the consent notice in force names the
mail provider, as in the automatic notes. Replies go to the
founder. One click unsubscribes from all optional mail (RFC 8058), and the
postal address is in every copy (CAN-SPAM, 15 U.S.C. 7704(a)(5)).

The picture is the one thing in any AMP mail that loads from a server. It is
the same address for every reader. Our own links carry the issue
(`utm_campaign=weekly-<date>`), never the reader.

**Preview** every copy a reader can get, sending nothing:

    npx tsx scripts/render-emails.ts <dir> weekly-<date>- --shots

## Who gets it

`WEEKLY_HOLD` (`weekly/audience.ts`) is the whole rule. It is asked when the
issue is queued and again right before each copy leaves.

| Held as             | Who                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `email-unverified`  | the address was never confirmed                                                                                                    |
| `no-contact`        | no follow-up or contact record                                                                                                     |
| `unsubscribed`      | opted out, or turned the newsletter off                                                                                            |
| `suppressed`        | the contact is suppressed (a bounce or an opt-out on record)                                                                       |
| `undeliverable`     | automatic mail to the account bounced or was marked as spam                                                                        |
| `held`              | a manual hold. One that starts "Family member" keeps only the automatic notes away once the account is classified `friends_family` |
| `internal`          | classified `internal`, or an address of our own                                                                                    |
| `email-changed`     | the account's address changed since it signed up                                                                                   |
| `student`           | rostered through a school org (California SOPIPA, Bus. & Prof. Code 22584(b)(1))                                                   |
| `possibly-a-child`  | first chose "I'm learning for myself" and has no practice of its own: the test the automatic notes use (`POSSIBLY_A_CHILD`)        |
| `already-sent`      | any record of this issue for the account, or for its address                                                                       |
| `welcomed-recently` | welcomed in the last 3 days                                                                                                        |
| `welcome-first`     | the automatic welcome is still to come                                                                                             |

An opt-out, a suppression, a bounce, a recent welcome and a copy already sent
count for the address, so they hold for a second account with the same one
(an opt-out binds the address: CAN-SPAM, 15 U.S.C. 7704(a)(4)(A)).

People who once replied, friends and family, and school staff get it. Someone
who had another message in the last 4 hours gets it when that window has
passed ([One message at a time](parent-signup.md#one-message-at-a-time)). The
audience is fixed when the issue is queued: someone who joins later gets the
next one.

**Count it first.** Numbers only, nothing queued or sent, from an API pod:

    node src/acquisition/cli.mjs weekly-count 2026-01-06

`send` is who would get it now, `held` the others by reason, `copies` the
copies by what differs in them.

## Never twice

- One row per account and issue: the issue is the row's stage
  (`weekly-<date>`), and the outbox is unique on account and stage.
- One record per account and issue in `amp_acquisition_messages`, intent
  `weekly-<date>`, purpose `followup`. A hand send of the same issue uses the
  same key, so neither follows the other.
- One lock per address, so two accounts with one address, or two runs at
  once, cannot both send.
- A send whose answer was lost is repeated with the same key and the same
  words, which the provider refuses to deliver twice, for 23 hours
  (`first_dispatch_at`; the provider keeps a key for 24). After that the copy
  stays unsent, and still counts as sent for its address.
- The answer is written to the row and to the record together or not at all,
  and only by the run that holds the row's lease.

A new date is a new issue, but whoever already had a weekly with the same
subject is left out of it. So an issue that was re-dated after it began goes
only to the people it had not reached. Changed the subject too, it goes to
everyone again.

## Turning it on

1. Add `weekly` to `AMP_PARENT_FOLLOWUP_STAGES` on the follow-up job, once the
   release that knows the name is live: an older one fails on it.
2. Merge the issue so its release is live before its time.

An issue starts within 6 hours of its time or not at all, so switching on
never sends an old one, and a copy unsent after 36 hours stays unsent. If the
picture is not being served, nothing goes, the job logs
`weekly-picture-missing` and exits 1, and the next run asks again.

## Stopping it

    echo '{"action":"hold-weekly","reason":"..."}' | node src/acquisition/cli.mjs apply

It works in the middle of an issue: it is read before each copy, so at most
the one being sent still goes. What is left stays queued. `release-weekly`
goes on with it, inside the same 36 hours. Taking `weekly` out of the job's
stages stops it too, from the next run and for good: what was queued ends
`stage-off`.

## Pace and the provider's limits

At most 20 copies a run and two a second. The provider allows ten requests a
second for a whole team ([rate limit](https://resend.com/docs/api-reference/rate-limit)),
and sign-in codes and receipts go through the same account.

Its free plan sends 100 mails a day and 3,000 a month; paid plans have no
daily limit ([quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits)).
Only the free plan's answers carry the day's count. When they do, the weekly
stops at 70 and goes on after midnight UTC, so sign-in mail keeps the rest of
the day. A spent quota also waits for midnight UTC, and the job logs
`weekly-provider-quota` and exits 1. A refusal for rate or quota costs the
copy nothing: no attempt, no record.

## What the job says

The follow-up job's line has `weekly`: `state` (`off`, `held` or `on`),
`queued`, `sent`, `unclear`, `stopped` and `deferred` by reason, and why the
run `ended` early. Counts, never an address. Bounces and complaints are read
back like any automatic mail's
([Bounces and complaints](parent-signup.md#bounces-and-complaints)).
