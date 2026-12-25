import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createAi } from "../src/index.js";
import { PROVIDERS, readAiSettings } from "../src/providers.js";

const request = { system: "Rules", content: "Page text about Acme", schema: z.object({ name: z.string() }) };
const custom = {
  AI_BASE_URL: "https://ai.example.com/v1", AI_PROVIDER_NAME: "Example",
  AI_PROVIDER_COUNTRY: "Kenya", AI_PROVIDER_HANDLING: "Example keeps nothing.",
};

interface Answer { finish?: "stop" | "length" | "refused"; text?: string; status?: number }

/** Each provider's own shape for the same answer. */
function shape(id: string, text: string, finish: NonNullable<Answer["finish"]>): unknown {
  if (id === "openai") {
    return {
      id: "r", object: "response", created_at: 1, model: "m", status: finish === "stop" ? "completed" : "incomplete",
      incomplete_details: finish === "stop" ? null : { reason: finish === "length" ? "max_output_tokens" : "content_filter" },
      output: [{ type: "message", id: "m", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }],
      usage: { input_tokens: 1, output_tokens: 1 },
    };
  }
  if (id === "anthropic") {
    const stop_reason = { stop: "end_turn", length: "max_tokens", refused: "refusal" }[finish];
    return { id: "m", type: "message", role: "assistant", model: "m", stop_reason, stop_sequence: null, content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } };
  }
  if (id === "google") {
    const finishReason = { stop: "STOP", length: "MAX_TOKENS", refused: "SAFETY" }[finish];
    return { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason }], usageMetadata: {} };
  }
  const finish_reason = { stop: "stop", length: "length", refused: "content_filter" }[finish];
  return { id: "c", created: 1, model: "m", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason }] };
}

function answering(id: string, ...answers: Answer[]) {
  const read = readAiSettings({ AI_PROVIDER: id, AI_MODEL: "some-model", ...custom });
  if (!read.ok) throw new Error(read.problem);
  const sent: { url: string; key: string; body: any; text: string }[] = [];
  const ai = createAi({
    settings: read.settings,
    apiKey: "test-key",
    fetch: async (url, init) => {
      const text = String(init?.body);
      sent.push({ url: String(url), key: ["authorization", "x-api-key", "x-goog-api-key"].map((name) => new Headers(init?.headers).get(name)).join(), body: JSON.parse(text), text });
      const { finish = "stop", text: answer = '{"name":"Acme"}', status = 200 } = answers[Math.min(sent.length, answers.length) - 1]!;
      const body = status === 200 ? shape(id, answer, finish) : { error: { message: "Page text about Acme", type: "x", code: status } };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    },
  });
  return { ai, sent };
}

const hosts: Record<string, string> = {
  openai: "https://api.openai.com/", anthropic: "https://api.anthropic.com/", google: "https://generativelanguage.googleapis.com/",
  openrouter: "https://openrouter.ai/api/v1/", deepseek: "https://api.deepseek.com/", mistral: "https://api.mistral.ai/v1/",
  grok: "https://api.grok.com/v1/", groq: "https://api.groq.com/openai/v1/", custom: "https://ai.example.com/v1/",
};
const everyone = [...Object.keys(PROVIDERS), "custom"];

describe.each(everyone)("extract with %s", (id) => {
  it("sends the request to that provider alone and returns the checked answer", async () => {
    const { ai, sent } = answering(id, {});
    expect(await ai.extract(request)).toEqual({ name: "Acme" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url.startsWith(hosts[id]!)).toBe(true);
    expect(sent[0]!.key).toContain("test-key");
    expect(sent[0]!.url + sent[0]!.text).toContain("some-model");
    for (const part of ["Rules", "Page text about Acme"]) expect(sent[0]!.text).toContain(part);
    expect(sent[0]!.text).toMatch(/properties/);
    expect(sent[0]!.body).not.toHaveProperty("tools");
  });

  it("asks in words when the model does not support a schema", async () => {
    const { ai, sent } = answering(id, { status: 400 }, { text: 'Here it is:\n```json\n{"name":"Acme"}\n```' });
    expect(await ai.extract(request)).toEqual({ name: "Acme" });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.text).toContain("Reply with one JSON object");
    expect(sent[1]!.text).not.toMatch(/json_schema|responseJsonSchema|output_config|output_format/);
  });

  it.each<[Answer, string, number]>([
    [{ finish: "refused", text: "" }, "content-filter", 1],
    [{ finish: "length", text: '{"name":"Ac' }, "length", 1],
    [{ text: '{"name":1}' }, "invalid output", 2],
    [{ status: 401 }, "status 401", 1],
    [{ status: 400 }, "status 400", 2],
  ])("fails on %j without repeating what was sent", async (answer, why, tries) => {
    const { ai, sent } = answering(id, answer);
    const error = await ai.extract(request).catch((e: unknown) => e as Error);
    expect(error).toMatchObject({ name: "AiError", reason: why });
    expect(`${String(error)} ${JSON.stringify(error)} ${String((error as Error).cause)}`).not.toContain("Acme");
    expect(sent).toHaveLength(tries);
  });
});

describe("what the notice promises", () => {
  it("keeps OpenRouter to companies that do not train on or keep the text", async () => {
    const { ai, sent } = answering("openrouter", {});
    await ai.extract(request);
    expect(sent[0]!.body.provider).toEqual({ data_collection: "deny", zdr: true, require_parameters: true });
  });

  it("asks OpenAI not to store the exchange", async () => {
    const { ai, sent } = answering("openai", {});
    await ai.extract(request);
    expect(sent[0]!.body.store).toBe(false);
  });
});

describe("readAiSettings", () => {
  it("has no default provider or model", () => {
    expect(readAiSettings({})).toEqual({ ok: false, problem: "AI_PROVIDER is not set" });
    expect(readAiSettings({ AI_PROVIDER: "openai" })).toEqual({ ok: false, problem: "AI_MODEL is not set" });
    expect(readAiSettings({ AI_PROVIDER: "toString", AI_MODEL: "m" }).ok).toBe(false);
  });

  it("needs a custom provider to say who it is", () => {
    const env = { AI_PROVIDER: "custom", AI_MODEL: "m", ...custom };
    expect(readAiSettings(env)).toMatchObject({ ok: true, settings: { provider: { name: "Example", country: "Kenya" } } });
    for (const key of Object.keys(custom)) expect(readAiSettings({ ...env, [key]: " " })).toMatchObject({ ok: false, problem: expect.stringContaining(key) });
    expect(readAiSettings({ ...env, AI_BASE_URL: "file:///x" }).ok).toBe(false);
  });
});
