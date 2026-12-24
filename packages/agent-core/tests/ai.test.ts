import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createAi } from "../src/index.js";

const schema = z.object({ name: z.string() });
const request = { system: "Rules", content: "Page text about Acme", schema };

function answering(...answers: { stop?: string; text?: string; status?: number }[]) {
  const bodies: any[] = [];
  const ai = createAi({
    apiKey: "test",
    fetch: async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      const { stop = "end_turn", text = '{"name":"Acme"}', status = 200 } = answers[Math.min(bodies.length, answers.length) - 1]!;
      const body = status === 200
        ? { id: "msg", type: "message", role: "assistant", model: "m", stop_reason: stop, content: text ? [{ type: "text", text }] : [], usage: {} }
        : { type: "error", error: { type: "invalid_request_error", message: "Page text about Acme" } };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    },
  });
  return { ai, bodies };
}

describe("extract", () => {
  it("asks for the schema and returns the parsed answer", async () => {
    const { ai, bodies } = answering({});
    expect(await ai.extract(request)).toEqual({ name: "Acme" });
    expect(bodies[0]).toMatchObject({ model: "claude-opus-5-6", system: "Rules", fallbacks: "default" });
    expect(bodies[0].output_config.format.schema.properties).toHaveProperty("name");
    expect(bodies[0]).not.toHaveProperty("tools");
  });

  it("tries once more when the answer did not match the schema", async () => {
    const { ai, bodies } = answering({ stop: "schema_enforcement_failed", text: "" }, {});
    expect(await ai.extract(request)).toEqual({ name: "Acme" });
    expect(bodies).toHaveLength(2);
  });

  it.each([
    [{ stop: "refusal", text: "" }, "refusal"],
    [{ stop: "max_tokens", text: '{"name":"Ac' }, "max_tokens"],
    [{ text: '{"name":1}' }, "invalid output"],
    [{ status: 400 }, "status 400"],
  ])("fails on %j without repeating what was sent", async (answer, why) => {
    const error = await answering(answer).ai.extract(request).catch((e: unknown) => e as Error);
    expect(error).toMatchObject({ name: "AiError", reason: why });
    expect(String(error)).not.toContain("Acme");
  });
});
