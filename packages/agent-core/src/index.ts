import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, generateText, NoObjectGeneratedError, Output, RetryError, type LanguageModel } from "ai";
import { z } from "zod";
import type { AiSettings } from "./providers.js";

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
  settings: AiSettings;
  apiKey: string;
  /** Lets tests answer without the network. */
  fetch?: typeof fetch;
}

/** Two tries of this at most, so a job has a known upper bound. */
const TRY_MS = 5 * 60_000;

// The SDK would otherwise print notes about settings a provider ignores.
globalThis.AI_SDK_LOG_WARNINGS = false;

function modelOf({ settings: { id, model, provider }, apiKey, fetch }: AiOptions): LanguageModel {
  const options = { apiKey, ...(fetch && { fetch }) };
  switch (id) {
    case "openai":
      return createOpenAI(options)(model);
    case "anthropic":
      return createAnthropic(options)(model);
    case "google":
      return createGoogle(options)(model);
    default:
      return createOpenAICompatible({
        ...options,
        name: id,
        baseURL: provider.baseURL!,
        supportsStructuredOutputs: true,
        // The privacy notice promises this about the companies it routes to.
        ...(id === "openrouter" && {
          transformRequestBody: (body) => ({ ...body, provider: { data_collection: "deny", zdr: true, require_parameters: true } }),
        }),
      })(model);
  }
}

function reasonOf(error: unknown): string {
  if (RetryError.isInstance(error)) return reasonOf(error.lastError);
  if (NoObjectGeneratedError.isInstance(error)) {
    return error.finishReason && error.finishReason !== "stop" ? error.finishReason : "invalid output";
  }
  if (APICallError.isInstance(error)) return error.statusCode ? `status ${error.statusCode}` : "connection";
  if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) return "timeout";
  return "unexpected";
}

/** The model may wrap its answer in a sentence or a code block. */
function parseAnswer<Schema extends z.ZodType>(schema: Schema, text: string): z.infer<Schema> {
  try {
    return schema.parse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  } catch {
    throw new AiError("invalid output");
  }
}

export function createAi(options: AiOptions): Ai {
  const model = modelOf(options);

  async function attempt<Schema extends z.ZodType>({ system, content, schema }: ExtractRequest<Schema>, enforce: boolean) {
    const result = await generateText({
      model,
      instructions: enforce
        ? system
        : `${system}\n\nReply with one JSON object and nothing else. It must match this JSON Schema:\n${JSON.stringify(z.toJSONSchema(schema))}`,
      prompt: content,
      maxOutputTokens: 16_000,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(TRY_MS),
      ...(enforce && { output: Output.object({ schema }) }),
      providerOptions: {
        // OpenAI would otherwise keep the exchange for its dashboard.
        openai: { store: false },
        // The SDK's other way forces a tool call, which newer models refuse.
        anthropic: { structuredOutputMode: "outputFormat" },
      },
    }).catch((error: unknown) => {
      throw new AiError(reasonOf(error));
    });
    if (result.finishReason !== "stop") throw new AiError(result.finishReason);
    return parseAnswer(schema, result.text);
  }

  return {
    async extract(request) {
      try {
        return await attempt(request, options.settings.provider.schema !== false);
      } catch (error) {
        // Many models cannot be held to a schema, and say so in different ways.
        // Asking in words works with all of them, and the answer is checked anyway.
        if (!(error instanceof AiError) || !["invalid output", "status 400", "status 404", "status 422"].includes(error.reason)) throw error;
        return attempt(request, false);
      }
    },
  };
}
