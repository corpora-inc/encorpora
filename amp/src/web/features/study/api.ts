import { z } from "zod";
import type { StudyApplication } from "../../../research/school-application";
import { AppError } from "../../lib/AppError";
import { request } from "../../lib/api";

const messages: Record<string, string> = {
  too_many_requests:
    "Too many applications from this network just now. Try again in an hour, or write to support@corpora.inc.",
  invalid_study_application: "Check the answers marked and try again.",
  study_application_unavailable: "That didn’t send. Try again in a minute.",
  request_origin_invalid: "Reload the page and try again.",
};

/** The application on `/schools/study`. Signed in, it carries the session,
 * so the application is linked to the account that made it. */
export async function sendStudyApplication(
  application: StudyApplication,
  token?: string,
) {
  try {
    await request("/research/school-application", z.unknown(), {
      body: application,
      ...(token ? { token } : {}),
    });
  } catch (error) {
    const code = error instanceof AppError ? (error.code ?? "") : "";
    throw new AppError(
      error instanceof AppError ? error.kind : "network",
      messages[code] ??
        (error instanceof AppError
          ? error.message
          : "That didn’t send. Check your connection and try again."),
      true,
    );
  }
}
