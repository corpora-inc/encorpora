import { workbookFilename, attachmentFilename } from "../src/workbook/filename";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/server/app.js";
import {
  ApiError,
  type LearnerTransaction,
  type Repository,
} from "../src/server/repository.js";
import type { WorkbookRecord } from "../src/workbook/contracts.js";
import {
  RendererUnavailable,
  type WorkbookRenderer,
} from "../src/workbook/pdf.js";
import { composableDate } from "../src/workbook/routes.js";
import { workbookWorker } from "../src/workbook/off-thread.js";
import { sampleLearners, simulateLearner } from "../src/workbook/synthetic.js";
import { freeAllowance } from "../src/learning/free-allowance.js";
import { randomUUID } from "node:crypto";

const learnerId = "7b8a3c1e-2f4d-4e6a-9b1c-0d2e3f4a5b6c";
const other = "11111111-2222-4333-8444-555555555555";
const today = new Date().toISOString().slice(0, 10);
const kindergartner = sampleLearners.find((l) => l.id === "new-kindergartner")!;
const third = sampleLearners.find((l) => l.id === "third-grade")!;

/** One learner's workbooks in memory; evidence from a synthetic learner. */
function memoryRepository(
  options: { access?: boolean; learner?: typeof third } = {},
) {
  const rows: (WorkbookRecord & { learnerId: string })[] = [];
  const simulated = simulateLearner(options.learner ?? third, Date.now());
  const repository = {
    hasConsent: async () => true,
    list: async (account: string) =>
      account === "parent"
        ? [{ id: learnerId, name: "Sample learner", birthYear: 2017 }]
        : [],
    transaction: async <T>(
      account: string,
      id: string,
      run: (tx: LearnerTransaction) => Promise<T>,
    ) => {
      if (account !== "parent" || id !== learnerId)
        throw new ApiError(404, "Learner not found");
      const mine = () => rows.filter((r) => r.learnerId === id);
      const tx = {
        hasAccess: async () => options.access ?? true,
        freeAllowance: async () => freeAllowance(100, 5),
        frontier: async () => simulated.frontier,
        skillEvidence: async () => simulated.evidence,
        recentAttempts: async () => simulated.attempts.slice(-12),
        workbooks: async (date?: string) =>
          mine()
            .filter((r) => !date || r.date === date)
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                b.number - a.number ||
                a.minutes - b.minutes,
            )
            .map((r) => ({ ...r })),
        workbook: async (workbookId: string) => {
          const found = mine().find((r) => r.id === workbookId);
          return found && { ...found };
        },
        saveWorkbook: async (record: WorkbookRecord) => {
          const found = mine().find(
            (r) =>
              r.date === record.date &&
              r.number === record.number &&
              r.minutes === record.minutes,
          );
          if (found) return { ...found };
          rows.push({ ...record, learnerId: id });
          return { ...record };
        },
        paperResultCounts: async () => new Map<string, number>(),
        setWorkbookPaper: async (
          workbookId: string,
          paper: WorkbookRecord["paper"],
        ) => {
          mine().find((r) => r.id === workbookId)!.paper = paper;
        },
      } as unknown as LearnerTransaction;
      return run(tx);
    },
  } as unknown as Repository;
  return { repository, rows };
}
/** Records each document it is asked to print. */
function fakeRenderer(fail = false) {
  const calls: { html: string; format: string; footer?: string }[] = [];
  const renderer: WorkbookRenderer = {
    async render(input) {
      calls.push(input);
      if (fail) throw new RendererUnavailable("Render service unreachable");
      return Buffer.from(`%PDF-1.7 ${input.format} ${calls.length}`);
    },
  };
  return { renderer, calls };
}
function app(
  repository: Repository,
  development = true,
  authenticate = async (request: { headers: Record<string, unknown> }) =>
    String(request.headers.authorization ?? "").replace(/^Bearer /, ""),
  workbookRenderer: WorkbookRenderer | null = fakeRenderer().renderer,
) {
  return buildApp({
    repository,
    development,
    authenticate: authenticate as never,
    workbookRenderer,
  });
}
const headers = { authorization: "Bearer parent" };
const url = `/api/v1/learners/${learnerId}/workbooks`;

test("draft options and rolls do not issue workbooks; explicit issue is retry-safe", async () => {
  const { repository, rows } = memoryRepository();
  const server = app(repository);
  try {
    const draft = {
      date: today,
      minutes: 45,
      paper: "letter",
      requestId: randomUUID(),
      choices: { areas: [], lean: "level", lesson: true },
    };
    for (const minutes of [45, 30, 60]) {
      const preview = await server.inject({
        method: "POST",
        url: `${url}/preview`,
        headers,
        payload: { ...draft, minutes },
      });
      assert.equal(preview.statusCode, 200, preview.body);
      assert.equal(preview.json().minutes, minutes);
      assert.equal(rows.length, 0);
    }
    const chosen = {
      ...draft,
      minutes: 60,
      choices: { areas: ["operations"], lean: "easier", lesson: false },
    };
    const preview = await server.inject({
      method: "POST",
      url: `${url}/preview`,
      headers,
      payload: chosen,
    });
    assert.equal(preview.statusCode, 200, preview.body);
    const rolled = await server.inject({
      method: "POST",
      url: `${url}/preview`,
      headers,
      payload: { ...chosen, requestId: randomUUID() },
    });
    assert.equal(rolled.statusCode, 200, rolled.body);
    assert.notEqual(rolled.json().code, preview.json().code);
    assert.deepEqual(
      (await server.inject({ url, headers })).json().workbooks,
      [],
    );
    const issued = await server.inject({
      method: "POST",
      url: `${url}/issue`,
      headers,
      payload: chosen,
    });
    assert.equal(issued.statusCode, 201, issued.body);
    assert.equal(issued.json().code, preview.json().code);
    assert.equal(issued.json().id, draft.requestId);
    assert.equal(rows.length, 1);
    const original = structuredClone(rows[0]);
    const retry = await server.inject({
      method: "POST",
      url: `${url}/issue`,
      headers,
      payload: chosen,
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().id, issued.json().id);
    assert.equal(rows.length, 1);
    // Preparing another set of options never mutates the saved questions.
    await server.inject({
      method: "POST",
      url: `${url}/preview`,
      headers,
      payload: { ...draft, requestId: randomUUID() },
    });
    assert.deepEqual(rows[0], original);
    assert.equal(rows.length, 1);
    assert.equal(
      (
        await server.inject({
          url: `${url}/${issued.json().id}/document`,
          headers,
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await server.inject({
          method: "POST",
          url: `${url}/preview`,
          headers: { authorization: "Bearer stranger" },
          payload: draft,
        })
      ).statusCode,
      404,
    );
  } finally {
    await server.close();
  }
});

test("a preview composes after the learner's transaction ends; an issue composes inside it", async () => {
  // A parent's Today previews a first workbook for each child. Composing one
  // takes about a second on the worker; held inside the learner's
  // transaction, it kept the learner's row and the account's lock, and a
  // hand-over to that child (the account's lock) and the child's page (their
  // row) waited behind it.
  const { repository } = memoryRepository();
  let open = 0;
  const watched = {
    ...repository,
    transaction: async <T>(
      account: string,
      id: string,
      run: (tx: LearnerTransaction) => Promise<T>,
    ) => {
      open += 1;
      try {
        return await repository.transaction(account, id, run);
      } finally {
        open -= 1;
      }
    },
  } as Repository;
  const worker = workbookWorker();
  const compose = worker.compose;
  const composedWithin: number[] = [];
  worker.compose = (input) => {
    composedWithin.push(open);
    return compose(input);
  };
  const server = app(watched);
  try {
    const draft = {
      date: today,
      minutes: 45,
      paper: "letter",
      requestId: randomUUID(),
      choices: { areas: [], lean: "level", lesson: true },
    };
    const preview = await server.inject({
      method: "POST",
      url: `${url}/preview`,
      headers,
      payload: draft,
    });
    assert.equal(preview.statusCode, 200, preview.body);
    assert.deepEqual(composedWithin, [0], "the preview composed after commit");
    const issued = await server.inject({
      method: "POST",
      url: `${url}/issue`,
      headers,
      payload: draft,
    });
    assert.equal(issued.statusCode, 201, issued.body);
    // Same plan, same workbook, wherever it was composed.
    assert.equal(issued.json().code, preview.json().code);
    assert.deepEqual(composedWithin, [0, 1], "the issue composed in turn");
  } finally {
    worker.compose = compose;
    await server.close();
  }
});

test("an account's previews take turns: the next is read and planned only once the one before is composed; another account's don't wait", async () => {
  // A parent's Today asks a preview for each child at once. Planned all at
  // once they only crowded the server ahead of its one compose at a time.
  const { repository } = memoryRepository();
  let opened = 0;
  const watched = {
    ...repository,
    transaction: async <T>(
      account: string,
      id: string,
      run: (tx: LearnerTransaction) => Promise<T>,
    ) => {
      opened += 1;
      // Another family, with the same sample learner as theirs.
      return repository.transaction(
        account === "neighbour" ? "parent" : account,
        id,
        run,
      );
    },
  } as Repository;
  const worker = workbookWorker();
  const compose = worker.compose;
  const held: (() => void)[] = [];
  const openedAtCompose: number[] = [];
  worker.compose = (input) => {
    openedAtCompose.push(opened);
    return new Promise<void>((release) => held.push(release)).then(() =>
      compose(input),
    );
  };
  const waitFor = async (done: () => boolean) => {
    for (let i = 0; i < 200 && !done(); i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(done());
  };
  const server = app(watched);
  try {
    const ask = (account = "parent") =>
      server.inject({
        method: "POST",
        url: `${url}/preview`,
        headers: { authorization: `Bearer ${account}` },
        payload: {
          date: today,
          minutes: 45,
          paper: "letter",
          requestId: randomUUID(),
          choices: { areas: [], lean: "level", lesson: true },
        },
      });
    const both = [ask(), ask()];
    await waitFor(() => held.length === 1);
    // The first is composing; the second has not been read yet.
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(opened, 1, "the second waited its turn");
    // Another family's goes at once.
    const neighbour = ask("neighbour");
    await waitFor(() => held.length === 2);
    assert.deepEqual(openedAtCompose, [1, 2]);
    held[1]!();
    assert.equal((await neighbour).statusCode, 200);
    held[0]!();
    await waitFor(() => held.length === 3);
    assert.deepEqual(openedAtCompose, [1, 2, 3]);
    held[2]!();
    for (const reply of await Promise.all(both))
      assert.equal(reply.statusCode, 200, reply.body);
    // A failed preview passes the turn on.
    worker.compose = () => Promise.reject(new Error("worker and inline both failed"));
    const failed = await ask();
    assert.equal(failed.statusCode, 500);
    worker.compose = compose;
    assert.equal((await ask()).statusCode, 200);
  } finally {
    worker.compose = compose;
    await server.close();
  }
});

test("the same date, number and length return the stored workbook; no number makes another", async () => {
  const { repository, rows } = memoryRepository();
  const server = app(repository);
  const body = { date: today, minutes: 45, paper: "letter" };
  const first = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { ...body, number: 1 },
  });
  assert.equal(first.statusCode, 201, first.body);
  const made = first.json();
  assert.equal(made.number, 1);
  assert.match(made.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.ok(made.problems >= 8, `${made.problems} problems`);
  assert.ok(Math.abs(made.estimatedMinutes - 45) <= 10);
  assert.ok(made.sections.some((s: { kind: string }) => s.kind === "practice"));

  const again = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { ...body, number: 1 },
  });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().id, made.id);
  assert.equal(again.json().code, made.code);
  assert.equal(rows.length, 1);

  const another = await server.inject({
    method: "POST",
    url,
    headers,
    payload: body,
  });
  assert.equal(another.statusCode, 201);
  assert.equal(another.json().number, 2);
  assert.notEqual(another.json().code, made.code);

  // A different length of the same number is its own workbook.
  const short = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { ...body, minutes: 30, number: 1 },
  });
  assert.equal(short.statusCode, 201);
  assert.equal(short.json().number, 1);
  assert.ok(short.json().estimatedMinutes < made.estimatedMinutes);

  // Paper size is a print preference: changing it keeps the problems.
  const a4 = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { ...body, number: 1, paper: "a4" },
  });
  assert.equal(a4.json().id, made.id);
  assert.equal(a4.json().paper, "a4");
  assert.equal(a4.json().code, made.code);

  const history = await server.inject({ url, headers });
  assert.equal(history.statusCode, 200);
  assert.deepEqual(
    history
      .json()
      .workbooks.map((w: { number: number; minutes: number }) => [
        w.number,
        w.minutes,
      ]),
    [
      [2, 45],
      [1, 30],
      [1, 45],
    ],
  );
  const filtered = await server.inject({
    url: `${url}?date=2020-01-01`,
    headers,
  });
  assert.deepEqual(filtered.json().workbooks, []);
});

test("composition is deterministic per learner, date and number", async () => {
  const codes = [];
  for (let i = 0; i < 2; i++) {
    const server = app(memoryRepository().repository);
    const made = await server.inject({
      method: "POST",
      url,
      headers,
      payload: { date: today, minutes: 60, paper: "letter", number: 3 },
    });
    codes.push(made.json().code);
  }
  assert.equal(codes[0], codes[1]);
});

test("a learner with no answers gets a workbook from the starting estimate", async () => {
  const server = app(memoryRepository({ learner: kindergartner }).repository);
  const made = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { date: today, minutes: 30, paper: "letter" },
  });
  assert.equal(made.statusCode, 201, made.body);
  assert.ok(made.json().problems > 0);
});

test("new workbooks are for today; stored ones of any date stay available", async () => {
  const { repository, rows } = memoryRepository();
  const server = app(repository);
  const old = await server.inject({
    method: "POST",
    url,
    headers,
    payload: { date: "2026-01-05", minutes: 45, paper: "letter" },
  });
  assert.equal(old.statusCode, 400);
  assert.match(old.json().error, /today/);
  assert.equal(rows.length, 0);
  assert.equal(composableDate(today, Date.now()), true);
  const day = 86_400_000;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  assert.equal(composableDate(iso(Date.now() + day), Date.now()), true);
  assert.equal(composableDate(iso(Date.now() - day), Date.now()), true);
  assert.equal(composableDate(iso(Date.now() - 2 * day), Date.now()), false);
  for (const payload of [
    { date: today, minutes: 40, paper: "letter" },
    { date: today, minutes: 45, paper: "legal" },
    { date: "2026-02-30", minutes: 45, paper: "letter" },
    { date: "0000-01-01", minutes: 45, paper: "letter" },
    { date: today, minutes: 45, paper: "letter", number: 0 },
    { date: today, minutes: 45, paper: "letter", extra: true },
  ]) {
    const response = await server.inject({
      method: "POST",
      url,
      headers,
      payload,
    });
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
  }
});

test("new workbooks require ownership and an allowance or license; a trial reaches only its own learner", async () => {
  const unlicensed = app(memoryRepository({ access: false }).repository, false);
  const denied = await unlicensed.inject({
    method: "POST",
    url,
    headers,
    payload: { date: today, minutes: 45, paper: "letter" },
  });
  assert.equal(denied.statusCode, 402);
  assert.equal((await unlicensed.inject({ url, headers })).statusCode, 200);

  const server = app(memoryRepository().repository);
  const stranger = await server.inject({
    url,
    headers: { authorization: "Bearer someone-else" },
  });
  assert.equal(stranger.statusCode, 404);
  const wrongLearner = await server.inject({
    url: `/api/v1/learners/${other}/workbooks`,
    headers,
  });
  assert.equal(wrongLearner.statusCode, 404);
  // A free trial's workbooks (tests/trial-workbooks.integration.ts) never
  // reach a parent's learner.
  const trial = await server.inject({
    url,
    headers: { authorization: "Bearer trial:abc" },
  });
  assert.equal(trial.statusCode, 404);
});

test("the PDF is rendered from the stored workbook for each request and never stored", async () => {
  const { repository } = memoryRepository();
  const { renderer, calls } = fakeRenderer();
  const auth = async (request: { headers: Record<string, unknown> }) =>
    String(request.headers.authorization ?? "").replace(/^Bearer /, "");
  const server = app(repository, true, auth, renderer);
  const made = (
    await server.inject({
      method: "POST",
      url,
      headers,
      payload: { date: today, minutes: 30, paper: "a4" },
    })
  ).json();
  const pdf = await server.inject({ url: `${url}/${made.id}/pdf`, headers });
  assert.equal(pdf.statusCode, 200);
  assert.equal(pdf.headers["content-type"], "application/pdf");
  assert.equal(
    attachmentFilename(pdf.headers["content-disposition"] as string, ""),
    workbookFilename(made, "Sample learner", "pdf", "A4"),
  );
  assert.equal(pdf.body, "%PDF-1.7 A4 1");
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.format, "A4");
  assert.ok(calls[0]!.html.includes("size:A4"));
  assert.ok(calls[0]!.html.includes(made.code));
  assert.ok(calls[0]!.html.includes("Workbook for Sample"));
  // Each composed page prints its own footer with the code; no browser footer.
  assert.ok(!calls[0]!.footer);
  assert.ok(calls[0]!.html.includes("data-compose"));
  // Not stored: the same request renders again, from the same document.
  const again = await server.inject({ url: `${url}/${made.id}/pdf`, headers });
  assert.equal(again.body, "%PDF-1.7 A4 2");
  assert.equal(calls[1]!.html, calls[0]!.html);
  const letter = await server.inject({
    url: `${url}/${made.id}/pdf?format=Letter`,
    headers,
  });
  assert.equal(letter.body, "%PDF-1.7 Letter 3");
  assert.ok(calls[2]!.html.includes("size:letter"));
  for (const bad of ["format=letter", "format=Legal", "paper=a4"]) {
    const response = await server.inject({
      url: `${url}/${made.id}/pdf?${bad}`,
      headers,
    });
    assert.equal(response.statusCode, 400, bad);
  }
  const missing = await server.inject({ url: `${url}/${other}/pdf`, headers });
  assert.equal(missing.statusCode, 404);
});

test("a renderer that is down or missing answers 503 with a next step, and is logged", async () => {
  const auth = async (request: { headers: Record<string, unknown> }) =>
    String(request.headers.authorization ?? "").replace(/^Bearer /, "");
  for (const renderer of [fakeRenderer(true).renderer, null]) {
    const { repository } = memoryRepository();
    const lines: string[] = [];
    const server = buildApp({
      repository,
      development: true,
      authenticate: auth as never,
      workbookRenderer: renderer,
    });
    server.addHook("onRequest", async (request) => {
      request.log.error = ((obj: unknown, msg?: string) => {
        lines.push(`error ${JSON.stringify(obj)} ${msg ?? ""}`);
      }) as never;
    });
    const made = (
      await server.inject({
        method: "POST",
        url,
        headers,
        payload: { date: today, minutes: 30, paper: "letter" },
      })
    ).json();
    const failed = await server.inject({
      url: `${url}/${made.id}/pdf`,
      headers,
    });
    assert.equal(failed.statusCode, 503);
    assert.equal(
      failed.json().error,
      "Your workbook is being prepared; try again in a minute.",
    );
    const logged = lines.find((l) => l.includes("Workbook PDF render failed"));
    assert.ok(logged, "the failure is logged");
    assert.match(logged!, /^error /);
    assert.match(
      logged!,
      renderer ? /Render service unreachable/ : /No workbook renderer/,
    );
  }
});

test("a stored version below reprintsFrom is not reprinted", async () => {
  const { repository, rows } = memoryRepository();
  const server = app(repository);
  const made = (
    await server.inject({
      method: "POST",
      url,
      headers,
      payload: { date: today, minutes: 30, paper: "letter" },
    })
  ).json();
  const item = rows[0]!.spec.sections[0]!.items[0]!;
  item.templateId = "round-large";
  item.templateVersion = 1;
  const reprinted = await server.inject({
    url: `${url}/${made.id}/pdf`,
    headers,
  });
  assert.equal(reprinted.statusCode, 200);
  item.templateVersion = 0;
  const pdf = await server.inject({ url: `${url}/${made.id}/pdf`, headers });
  assert.equal(pdf.statusCode, 410);
  assert.match(pdf.json().error, /Make today's workbook/);
});

test("a workbook with an unsupported template version is not reprinted as if unchanged", async () => {
  const { repository, rows } = memoryRepository();
  const server = app(repository);
  const made = (
    await server.inject({
      method: "POST",
      url,
      headers,
      payload: { date: today, minutes: 30, paper: "letter" },
    })
  ).json();
  // A supported older version may reprint through reprintsFrom. Version 0
  // predates every published template, regardless of the dated selection.
  rows[0]!.spec.sections[0]!.items[0]!.templateVersion = 0;
  const pdf = await server.inject({ url: `${url}/${made.id}/pdf`, headers });
  assert.equal(pdf.statusCode, 410);
  assert.match(pdf.json().error, /Make today's workbook/);
  const history = await server.inject({
    url: `${url}?date=0000-01-01`,
    headers,
  });
  assert.equal(history.statusCode, 400);
});

test("without a renderer, history says so and the printable document downloads instead", async () => {
  const auth = async (request: { headers: Record<string, unknown> }) =>
    String(request.headers.authorization ?? "").replace(/^Bearer /, "");
  const server = app(memoryRepository().repository, true, auth, null);
  const made = (
    await server.inject({
      method: "POST",
      url,
      headers,
      payload: { date: today, minutes: 30, paper: "a4" },
    })
  ).json();
  assert.equal((await server.inject({ url, headers })).json().pdf, false);
  const document = await server.inject({
    url: `${url}/${made.id}/document`,
    headers,
  });
  assert.equal(document.statusCode, 200);
  assert.match(document.headers["content-type"] as string, /text\/html/);
  assert.equal(
    attachmentFilename(document.headers["content-disposition"] as string, ""),
    workbookFilename(made, "Sample learner", "html"),
  );
  assert.ok(document.body.includes(made.code));
  assert.ok(document.body.includes("size:A4"));
  const rendering = app(memoryRepository().repository);
  assert.equal((await rendering.inject({ url, headers })).json().pdf, true);
});

test("with a public URL, the printed results page carries a QR code to the results route", async () => {
  const auth = async (request: { headers: Record<string, unknown> }) =>
    String(request.headers.authorization ?? "").replace(/^Bearer /, "");
  for (const publicUrl of ["https://amp.example", undefined]) {
    const { renderer, calls } = fakeRenderer();
    const server = buildApp({
      repository: memoryRepository().repository,
      development: true,
      authenticate: auth as never,
      workbookRenderer: renderer,
      publicUrl,
    });
    const made = (
      await server.inject({
        method: "POST",
        url,
        headers,
        payload: { date: today, minutes: 30, paper: "letter" },
      })
    ).json();
    const pdf = await server.inject({ url: `${url}/${made.id}/pdf`, headers });
    assert.equal(pdf.statusCode, 200);
    const html = calls[0]!.html;
    if (publicUrl) {
      assert.ok(html.includes("Scan the code"));
      assert.ok(html.includes("<svg"), "QR code drawn");
    } else assert.ok(html.includes("with the workbook code"));
  }
});
