/** Server-sent events, parsed from text that arrives in any pieces: a frame,
 * a line, a UTF-8 character or a CRLF may be split across chunks. */
export class EventStreamParser {
  private buffer = "";
  private event = "";
  private data: string[] = [];
  constructor(
    private readonly dispatch: (event: string, data: string) => void,
  ) {}

  push(text: string) {
    const buffer = this.buffer + text;
    let start = 0;
    for (let i = 0; i < buffer.length; i++) {
      const char = buffer[i];
      if (char !== "\n" && char !== "\r") continue;
      // A CR at the end may be half of a CRLF: wait for the next piece.
      if (char === "\r" && i === buffer.length - 1) break;
      const line = buffer.slice(start, i);
      if (char === "\r" && buffer[i + 1] === "\n") i++;
      start = i + 1;
      this.line(line);
    }
    this.buffer = buffer.slice(start);
  }

  private line(line: string) {
    if (line === "") {
      if (this.data.length)
        this.dispatch(this.event || "message", this.data.join("\n"));
      this.event = "";
      this.data = [];
      return;
    }
    // A comment (`: ping`): bytes that say the stream is alive, nothing more.
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") this.event = value;
    else if (field === "data") this.data.push(value);
  }
}

/** An answer that may come in parts (src/server/answer-stream.ts). Plain JSON
 * is the whole answer; a stream shows each part and gives its last event. One
 * that ends without an answer broke off, and is an error. */
export async function readAnswer(
  response: Response,
  onPart: (part: any) => void,
): Promise<unknown> {
  if (
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  )
    return response.json();
  let answer: { data: unknown } | null = null;
  const parser = new EventStreamParser((event, data) => {
    if (event === "part") onPart(JSON.parse(data));
    else if (event === "answer") answer = { data: JSON.parse(data) };
  });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parser.push(decoder.decode(value, { stream: true }));
  }
  if (!answer) throw new Error("The answer broke off");
  return (answer as { data: unknown }).data;
}
