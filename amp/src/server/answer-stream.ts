import { PassThrough } from "node:stream";
import type { FastifyReply, FastifyRequest } from "fastify";
import { frame } from "../schools/live/sse";

/** An answer that can show as it is written (docs/ai-help.md): `part` events,
 * then the whole answer as one `answer` event. With nothing to show on the
 * way, or a client that doesn't ask for events, it is plain JSON, and what
 * fails before the first part is an ordinary error. */
export async function answerStream<Part, Answer>(
  request: FastifyRequest,
  reply: FastifyReply,
  run: (show?: (part: Part) => void) => Promise<Answer>,
): Promise<Answer | FastifyReply> {
  if (!request.headers.accept?.includes("text/event-stream")) return run();
  let body: PassThrough | undefined;
  const write = (event: string, data: unknown) => {
    // Someone who left still gets their answer saved.
    if (body && !body.destroyed) body.write(frame(event, data));
  };
  try {
    const answer = await run((part) => {
      if (!body) {
        body = new PassThrough();
        reply
          .header("Content-Type", "text/event-stream; charset=utf-8")
          // nginx passes each event on as it comes.
          .header("X-Accel-Buffering", "no")
          .send(body);
      }
      write("part", part);
    });
    if (!body) return answer;
    write("answer", answer);
  } catch (error) {
    if (!body) throw error;
    // Ending without an answer tells the client it failed.
    request.log.error({ err: error }, "an answer stream failed");
  }
  body.end();
  return reply;
}
