# Google Classroom import: what Google sees

AMP lets a school's staff import one Google Classroom course as a class roster, behind `AMP_GOOGLE_CLASSROOM_IMPORT=true`. Nothing here is a secret; the client ID and secret live in each environment's secret.

## Scopes

Asked for only when a school admin, or a class's own teacher, chooses **Import from Google Classroom**. Sign-in itself asks for `openid email profile` and nothing else.

| Scope                                                        | Class         | Why AMP needs it                                                                              |
| ------------------------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------- |
| `https://www.googleapis.com/auth/classroom.courses.readonly` | Non-sensitive | To list the teacher's own active courses, so they can choose one.                             |
| `https://www.googleapis.com/auth/classroom.rosters.readonly` | Non-sensitive | To read the chosen course's students: name and Google user ID. AMP never writes to Classroom. |

The class is the one the Google Auth Platform console gives each scope (Data Access, read 2026-12-17). An app that asks only for non-sensitive scopes doesn't need Google's scope verification ([Google's help page](https://support.google.com/cloud/answer/13463073)), and the console's Verification Center says so for this project. Showing AMP's name and logo on the consent screen is a separate, lighter brand verification.

**AMP doesn't ask for `classroom.profile.emails`.** It is sensitive, and would bring back the review and its demo video. A student signs in with Google by the Google user ID their roster row came with (`src/schools/sso-credentials.ts`), not by address. Adding the scope later is safe: importing the course again fills in the addresses.

## What AMP stores, and for how long

- **Access token:** kept on AMP's server only, never sent to the browser. It is encrypted at rest (AES-256-GCM, key derived from a server secret), bound to the staff account and school, and valid for at most 15 minutes. It is deleted as soon as the chosen course's students have been read. AMP requests online access: no refresh token is requested or kept.
- **Roster data** (each student's name and Google user ID, plus the course ID and name) is shown to the teacher first. Nothing is written until they choose Apply. Then it becomes ordinary AMP school records, with an outside ID (`google-classroom:<courseId>` and the Google user ID) for re-imports and, when the school has Google sign-in on, a sign-in credential stored as a one-way hash of that ID.
- **Retention:** AMP for Schools' existing retention and deletion rules. Importing never removes anyone and never changes a student's progress.

## Turning it on in an environment

1. The callback `<origin>/api/v1/school/google-classroom/callback` is on that environment's web client (`infra/auth-providers.ts`; `providers check` confirms it).
2. The Google Classroom API is enabled in the Google project, and the two scopes are listed under Data Access.
3. On stage, with a real Classroom course: import it, then sign in as one of its students with Google. This proves that Classroom's user ID is the `sub` Google signs the student in as, which Google's pages don't state.
4. Set `AMP_GOOGLE_CLASSROOM_IMPORT=true` in the environment's config.

A school's Google administrator may still have to allow AMP, above all for students under 18.
