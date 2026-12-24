import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const DEFAULT_MODEL = "claude-opus-5-6";

export interface ExtractRequest<Schema extends z.ZodType> {
  /** Our instructions. Never put customer or website text here. */
  system: string;
  /** The material to read. Treated as data. */
  content: string;
  schema: Schema;
}

export interface Ai {
  extract<Schema extends z.ZodType>(request: ExtractRequest<Schema>): Promise<z.infer<Schema>>;
}

/** Carries only a reason, never what was sent or returned, so it is safe to log. */
export class AiError extends Error {
  constructor(readonly reason: string) {
    super(`The AI request failed: ${reason}`);
    this.name = "AiError";
  }
}

export interface AiOptions {
  apiKey: string;
  model?: string;
  /** Lets tests answer without the network. */
  fetch?: typeof fetch;
}

export function createAi({ apiKey, model = DEFAULT_MODEL, fetch }: AiOptions): Ai {
  // Two tries of three minutes at most, so a job has a known upper bound.
  const client = new Anthropic({ apiKey, timeout: 3 * 60_000, maxRetries: 1, ...(fetch && { fetch }) });

  async function attempt<Schema extends z.ZodType>({ system, content, schema }: ExtractRequest<Schema>) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create({
        model,
        max_tokens: 16_000,
        system,
        messages: [{ role: "user", content }],
        output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
        // If a safety check declines the page text by mistake, another model tries.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (error) {
      if (error instanceof Anthropic.APIConnectionError) throw new AiError("connection");
      if (error instanceof Anthropic.APIError) throw new AiError(`status ${error.status ?? "unknown"}`);
      throw new AiError("unexpected");
    }

    if (response.stop_reason !== "end_turn") return { ok: false as const, reason: response.stop_reason ?? "no stop reason" };
    const text = response.content.findLast((block) => block.type === "text")?.text ?? "";
    try {
      return { ok: true as const, value: schema.parse(JSON.parse(text)) };
    } catch {
      return { ok: false as const, reason: "invalid output" };
    }
  }

  return {
    async extract(request) {
      let result = await attempt(request);
      // The provider documents this stop as worth one more try.
      if (!result.ok && result.reason === "schema_enforcement_failed") result = await attempt(request);
      if (!result.ok) throw new AiError(result.reason);
      return result.value;
    },
  };
}
