import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { costMicros, noUsage, type AiModel, type AiUsage } from "./models";

export type AiMessage = { role: "user" | "assistant"; content: string };
export type AiRequest<T> = {
  model: AiModel;
  /** The same for every request of its kind, so it is cached. */
  system: string;
  messages: AiMessage[];
  schema: z.ZodType<T>;
  /** Thinking counts toward this. */
  maxTokens: number;
  timeoutMs: number;
  /** Called with the reply's JSON so far, each time it grows. */
  onText?: (json: string) => void;
};
export type AiFailure = "refused" | "cut-off" | "malformed" | "unavailable";
export type AiResult<T> = { costMicros: number; usage: AiUsage; ms: number } & (
  { ok: true; value: T } | { ok: false; reason: AiFailure; detail?: string }
);
export interface AiClient {
  ask<T>(request: AiRequest<T>): Promise<AiResult<T>>;
}

type Reply = Pick<Anthropic.Message, "content" | "stop_reason" | "usage">;
export type Send = (
  body: Anthropic.MessageCreateParamsNonStreaming,
  options: { timeout: number; onText?: (json: string) => void },
) => Promise<Reply>;

/** One call, one parsed reply. Nothing is thrown: every caller has a
 * prebaked answer to show instead, and a failure still reports its cost.
 * The log names the failure, never the prompt or the reply. */
export function aiClient(send: Send): AiClient {
  return {
    async ask(request) {
      const started = performance.now();
      const done = (usage: AiUsage) => ({
        usage,
        costMicros: costMicros(request.model, usage),
        ms: Math.round(performance.now() - started),
      });
      let reply: Reply;
      // The schema alone: with the SDK's own parser in it, a streamed reply
      // that is cut off throws, and its reason and cost are lost.
      const { type, schema } = zodOutputFormat(request.schema);
      try {
        reply = await send(
          {
            // The US profile: processed in the United States only.
            model: `us.anthropic.${request.model}`,
            max_tokens: request.maxTokens,
            system: [
              {
                type: "text",
                text: request.system,
                cache_control: { type: "ephemeral" },
              },
            ],
            messages: request.messages,
            output_config: {
              effort: "low",
              format: { type, schema },
            },
          },
          { timeout: request.timeoutMs, onText: request.onText },
        );
      } catch (error) {
        // Timers can fire a moment early.
        const late = performance.now() - started >= request.timeoutMs - 50;
        return {
          // A call given up on may still be billed: count the most it could
          // cost, at three characters a token.
          ...done(
            late
              ? {
                  ...noUsage,
                  input: Math.ceil(
                    (request.system.length +
                      request.messages.reduce(
                        (sum, m) => sum + m.content.length,
                        0,
                      )) /
                      3,
                  ),
                  output: request.maxTokens,
                }
              : noUsage,
          ),
          ok: false,
          reason: "unavailable",
          detail: error instanceof Error ? error.name : "unknown",
        };
      }
      const spent = done({
        input: reply.usage.input_tokens,
        output: reply.usage.output_tokens,
        cacheRead: reply.usage.cache_read_input_tokens ?? 0,
        cacheWrite: reply.usage.cache_creation_input_tokens ?? 0,
      });
      if (reply.stop_reason === "refusal")
        return { ...spent, ok: false, reason: "refused" };
      if (reply.stop_reason === "max_tokens")
        return { ...spent, ok: false, reason: "cut-off" };
      // A reply can open with thinking blocks: read by type, not position.
      const text = reply.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("");
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return { ...spent, ok: false, reason: "malformed" };
      }
      const parsed = request.schema.safeParse(json);
      return parsed.success
        ? { ...spent, ok: true, value: parsed.data }
        : { ...spent, ok: false, reason: "malformed" };
    },
  };
}

/** Claude on Amazon Bedrock. Use a key only from an account whose retention
 * mode is `none`, so AWS stores no prompt or reply and shares none with
 * Anthropic (docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html). */
export function bedrockClient(config: {
  region: string;
  apiKey: string;
}): AiClient {
  const bedrock = new AnthropicBedrock({
    awsRegion: config.region,
    apiKey: config.apiKey,
    maxRetries: 1,
  });
  // One clock for the call and its retry: no one waits for two timeouts.
  return aiClient((body, { timeout, onText }) => {
    const stream = bedrock.messages.stream(body, {
      signal: AbortSignal.timeout(timeout),
    });
    if (onText) stream.on("text", (_, json) => onText(json));
    return stream.finalMessage();
  });
}
