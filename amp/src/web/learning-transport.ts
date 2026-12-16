import { queryOptions } from "@tanstack/react-query";
import { readAnswer } from "./lib/event-stream";
import { requestFetch, requestWith } from "./lib/request-transport";
import { qk } from "./lib/keys";
import { observeLearningRequest } from "./lib/learning-analytics";
import { invoke } from "@tauri-apps/api/core";
import { nativeRuntime } from "./native-runtime";
import { AccountSessionChanged } from "./lib/account-session";

type NativeRequest = {
  kind: string;
  templateId?: string;
  learnerId?: string;
  bookId?: string;
  body?: unknown;
  capabilities?: string[];
};
function nativeRequest(path: string, body?: unknown): NativeRequest {
  if (path === "/family" && body === undefined) return { kind: "family" };
  if (path === "/learners" && body === undefined) return { kind: "learners" };
  const lesson = /^\/problem-lessons\/([a-z0-9-]{1,100})$/.exec(path);
  if (lesson && body === undefined)
    return { kind: "problem-lesson", templateId: lesson[1] };
  const url = new URL(path, "https://native.invalid");
  const match =
    /^\/learners\/([0-9a-f-]{36})\/(progress|frontier|starting-point|birth-year|batches|attempts|hints|lesson-support|books)(?:\/([a-z0-9-]+)\/open)?$/.exec(
      url.pathname,
    );
  if (!match)
    throw new Error("This action requires the configured web application.");
  const [, learnerId, action, bookId] = match;
  if (action === "books" && bookId && body !== undefined)
    return { kind: "open-book", learnerId, bookId, body };
  if (action === "books" && !bookId && body === undefined)
    return {
      kind: "books",
      learnerId,
      capabilities: (url.searchParams.get("readerCapabilities") ?? "")
        .split(",")
        .filter(Boolean),
    };
  if (action === "progress" && body === undefined)
    return { kind: "progress", learnerId };
  if (action === "frontier" && body === undefined)
    return { kind: "frontier", learnerId };
  if (action === "starting-point")
    return body === undefined
      ? { kind: "starting-point", learnerId }
      : { kind: "set-starting-point", learnerId, body };
  const kinds: Record<string, string> = {
    "birth-year": "set-birth-year",
    batches: "batch",
    attempts: "attempt",
    hints: "hint",
    "lesson-support": "lesson-support",
  };
  if (kinds[action] && body !== undefined)
    return { kind: kinds[action], learnerId, body };
  throw new Error("This action is unavailable in the native app.");
}
export function learningRequest(
  path: string,
  token: string | null,
  body?: unknown,
  onPart?: (part: any) => void,
) {
  return requestWith(() => sendLearningRequest(path, token, body, onPart), {
    token,
    body,
  });
}
async function sendLearningRequest(
  path: string,
  token: string | null,
  body?: unknown,
  onPart?: (part: any) => void,
): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  if (!nativeRuntime) {
    const method = body === undefined ? "GET" : "POST";
    const observe = observeLearningRequest(path, method);
    try {
      const response = await requestFetch(`/api/v1${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          ...(onPart ? { accept: "text/event-stream" } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok)
        observe(
          "failed",
          response.status === 401
            ? "authentication"
            : response.status === 403
              ? "permission"
              : response.status < 500
                ? "validation"
                : "unavailable",
        );
      return {
        ok: response.ok,
        status: response.status,
        json: async () => {
          try {
            const data = onPart
              ? await readAnswer(response, onPart)
              : await response.json();
            if (response.ok) observe("succeeded");
            return data;
          } catch (error) {
            observe("failed", "contract");
            throw error;
          }
        },
      };
    } catch (error) {
      observe("failed", "network");
      throw error;
    }
  }
  if (!token) throw new Error("Please sign in to continue.");
  try {
    const response = await invoke<{ status: number; data: unknown }>(
      "native_learning_request",
      { handle: token, request: nativeRequest(path, body) },
    );
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: async () => response.data,
    };
  } catch (error) {
    if (error === "sign-in-required")
      throw new Error(
        "Your native session has expired. Sign out and sign in again.",
      );
    if (error === "session-changed") throw new AccountSessionChanged();
    throw new Error(
      "The learning service could not be reached. Please try again.",
    );
  }
}
/** The learning catalog in the Query cache, read once per session: the
 * lesson reader (app/LegacyApp.tsx), a lesson address's alias
 * (app/legacy-aliases.ts) and search share one download. */
export const learningCatalogOptions = queryOptions({
  queryKey: qk.searchCatalog(),
  queryFn: (): Promise<any> => learningCatalog(),
  staleTime: Infinity,
});
export async function learningCatalog(): Promise<any> {
  if (nativeRuntime)
    return invoke("read_public_resource", { resource: "catalog" });
  const response = await learningRequest("/catalog", null);
  if (!response.ok) throw new Error("The learning service is unavailable.");
  return response.json();
}
