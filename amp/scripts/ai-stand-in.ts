import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "playwright";

/** A stand-in for the model on this machine, reached through the SDK's own
 * base-URL setting, so AMP's server runs as it ships and nothing is billed.
 * It streams a reply a few characters at a time. `answer` gets the request
 * and gives the reply, or null for a model that fails. */
export async function aiStandIn(answer: (body: string) => object | null) {
  const pace = { beforeMs: 700, stepMs: 15 };
  const sent: string[] = [];
  const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    sent.push(body);
    const reply = answer(body);
    await wait(pace.beforeMs);
    if (!reply) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          type: "error",
          error: { type: "invalid_request_error", message: "stand-in" },
        }),
      );
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type: string, data: object) =>
      response.write(
        `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`,
      );
    send("message_start", {
      message: {
        id: `msg_${sent.length}`,
        type: "message",
        role: "assistant",
        model: "stand-in",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 900, output_tokens: 1 },
      },
    });
    send("content_block_start", {
      index: 0,
      content_block: { type: "text", text: "" },
    });
    for (const text of JSON.stringify(reply).match(/[^]{1,5}/g) ?? []) {
      send("content_block_delta", {
        index: 0,
        delta: { type: "text_delta", text },
      });
      if (pace.stepMs) await wait(pace.stepMs);
    }
    send("content_block_stop", { index: 0 });
    send("message_delta", {
      delta: { stop_reason: "end_turn", stop_sequence: null },
      usage: { output_tokens: 180 },
    });
    send("message_stop", {});
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, {
    AMP_AI_BEDROCK_API_KEY: "stand-in",
    AMP_AI_BEDROCK_REGION: "us-east-1",
    AMP_AI_AUDIENCE: "all",
    ANTHROPIC_BEDROCK_MANTLE_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  });
  return { sent, pace, close: () => server.close() };
}

/** Watches the latest reply being written, frame by frame: how many lengths
 * it was seen at, what went wrong in its words, and whether `still` moved. */
export const watchReply = (page: Page, exchange: string, still: string) =>
  page.evaluate(
    async ([exchange, still]) => {
      const lengths = new Set<number>();
      const problems = new Set<string>();
      const place = () => {
        const box = document.querySelector(still!)!.getBoundingClientRect();
        return [box.top, box.bottom].map(Math.round).join();
      };
      const before = place();
      while (document.querySelector("[aria-live][aria-busy=true]")) {
        const words = [...document.querySelectorAll(exchange!)]
          .at(-1)!
          .querySelectorAll("p, li");
        const text = [...words].map((node) => node.textContent).join("\n");
        if (text) lengths.add(text.length);
        const raw = /[*${}\\]|Student/.exec(
          [...words]
            .map((node) => {
              const copy = node.cloneNode(true) as Element;
              for (const math of copy.querySelectorAll(".katex")) math.remove();
              return copy.textContent;
            })
            .join("\n"),
        );
        if (raw) problems.add(`shows ${raw[0]}`);
        if (place() !== before) problems.add(`${still} moved`);
        await new Promise(requestAnimationFrame);
      }
      return { steps: lengths.size, problems: [...problems] };
    },
    [exchange, still],
  );
