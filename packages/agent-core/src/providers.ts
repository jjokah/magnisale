/**
 * The AI providers an operator can choose from. No SDK is imported here, so the
 * API can say who the provider is without being able to call it.
 */

/** What the consent screen and the privacy notice say about the provider in use. */
export interface AiDisclosure {
  /** Also recorded with each agreement. */
  name: string;
  /** Reads naturally after "in". */
  country: string;
  /** Whole sentences: how long it keeps the text and whether it trains on it. */
  handling: string;
}

export interface AiProvider extends AiDisclosure {
  /** Absent for providers with their own SDK. */
  baseURL?: string;
  /** False when it cannot hold an answer to a schema. The prompt then carries the schema. */
  schema?: boolean;
}

/**
 * Published terms, checked on 2026-12-25. Each entry's `handling` is shown to
 * customers and assumes the account steps in infra/README.md, so recheck both
 * before switching a provider on.
 */
export const PROVIDERS = {
  // https://developers.openai.com/api/docs/guides/your-data
  openai: {
    name: "OpenAI",
    country: "the United States",
    handling:
      "OpenAI normally deletes the text and its answer within 30 days, but may keep them longer where the law requires or to investigate misuse. It does not use them to train its models.",
  },
  // https://privacy.claude.com/en/articles/7996866
  anthropic: {
    name: "Anthropic",
    country: "the United States",
    handling:
      "Anthropic normally deletes the text and its answer within 30 days, but may keep them longer where the law requires or to investigate misuse. It does not use them to train its models.",
  },
  // https://ai.google.dev/gemini-api/docs/usage-policies and /gemini-api/terms, paid services
  google: {
    name: "Google",
    country: "the United States",
    handling:
      "Google keeps the text and its answer for 55 days to detect misuse, or longer where the law requires. It does not use them to improve its products.",
  },
  // https://openrouter.ai/docs/guides/privacy/data-collection and /privacy/zdr
  openrouter: {
    name: "OpenRouter",
    country: "the United States",
    handling:
      "OpenRouter passes the text to the company that runs the AI model, which may be in another country. We allow only companies that do not train on it and that keep it only if needed to prevent misuse. OpenRouter does not normally store the text, but may keep a small anonymous sample.",
    baseURL: "https://openrouter.ai/api/v1",
  },
  // https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html
  deepseek: {
    name: "DeepSeek",
    country: "China",
    handling:
      "DeepSeek stores the text in China. It does not say how long it keeps it, and it may use it to train its models.",
    baseURL: "https://api.deepseek.com",
    schema: false,
  },
  // https://legal.mistral.ai/terms/privacy-policy
  mistral: {
    name: "Mistral AI",
    country: "France",
    handling:
      "Mistral AI keeps the text and its answer for 30 days to detect misuse. We have opted out of their use for training.",
    baseURL: "https://api.mistral.ai/v1",
  },
  // https://docs.grok.com/developers/faq/security. The company was called xAI.
  grok: {
    name: "SpaceXSI (Grok)",
    country: "the United States",
    handling:
      "SpaceXSI normally deletes the text and its answer within 30 days, but may keep them longer where the law requires or to investigate misuse. It does not use them to train its models.",
    baseURL: "https://api.grok.com/v1",
  },
  // https://console.groq.com/docs/your-data
  groq: {
    name: "Groq",
    country: "the United States",
    handling:
      "Groq does not normally keep the text. It may keep it for up to 30 days to fix faults or investigate misuse, or longer where the law requires.",
    baseURL: "https://api.groq.com/openai/v1",
  },
} satisfies Record<string, AiProvider>;

export type ProviderId = keyof typeof PROVIDERS | "custom";

export interface AiSettings {
  id: ProviderId;
  model: string;
  provider: AiProvider;
}

export type AiEnv = Partial<
  Record<"AI_PROVIDER" | "AI_MODEL" | "AI_BASE_URL" | "AI_PROVIDER_NAME" | "AI_PROVIDER_COUNTRY" | "AI_PROVIDER_HANDLING", string>
>;

/**
 * The operator's choice. There is no default provider or model. The API and the
 * workers both read it here, so they agree on whether it is complete.
 */
export function readAiSettings(env: AiEnv): { ok: true; settings: AiSettings } | { ok: false; problem: string } {
  const get = (key: keyof AiEnv) => env[key]?.trim() ?? "";
  const id = get("AI_PROVIDER").toLowerCase();
  const model = get("AI_MODEL");
  if (!id) return { ok: false, problem: "AI_PROVIDER is not set" };
  if (!model) return { ok: false, problem: "AI_MODEL is not set" };
  if (Object.hasOwn(PROVIDERS, id)) {
    const known = id as keyof typeof PROVIDERS;
    return { ok: true, settings: { id: known, model, provider: PROVIDERS[known] } };
  }
  if (id !== "custom") {
    return { ok: false, problem: `AI_PROVIDER must be one of ${Object.keys(PROVIDERS).join(", ")} or custom` };
  }

  // Any service that speaks OpenAI's chat format. Customers must be told who it
  // is, so it cannot be used until that is filled in.
  for (const key of ["AI_BASE_URL", "AI_PROVIDER_NAME", "AI_PROVIDER_COUNTRY", "AI_PROVIDER_HANDLING"] as const) {
    if (!get(key)) return { ok: false, problem: `${key} is not set, which a custom provider needs` };
  }
  const baseURL = get("AI_BASE_URL");
  if (!/^https?:$/.test(URL.parse(baseURL)?.protocol ?? "")) return { ok: false, problem: "AI_BASE_URL is not a web address" };
  return {
    ok: true,
    settings: {
      id,
      model,
      provider: { name: get("AI_PROVIDER_NAME"), country: get("AI_PROVIDER_COUNTRY"), handling: get("AI_PROVIDER_HANDLING"), baseURL },
    },
  };
}

export const disclosureOf = ({ provider: { name, country, handling } }: AiSettings): AiDisclosure => ({ name, country, handling });
