import type { AppType } from "@magnisale/api/types";
import { hc } from "hono/client";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const OFFLINE = "We could not reach Magnisale. Check your connection and try again.";

// The API refuses state-changing requests without this header (CSRF defence).
function client(companyId?: string) {
  return hc<AppType>(window.location.origin, {
    headers: {
      "x-magnisale-csrf": "1",
      ...(companyId && { "x-magnisale-company": companyId }),
    },
    init: { credentials: "same-origin" },
  }).api.v1;
}

const { account, meta } = client();
export const api = { account, meta };
// Bind a read or write to the organisation on screen even if another tab
// has since changed the shared session cookie.
export const companyApi = (companyId: string) => client(companyId);

type JsonResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type Body<R> = R extends { json(): Promise<infer T> } ? T : never;
// Every failure from the API has the shape { detail }.
type Success<R> = Exclude<Body<R>, { detail: string }>;

/** Check the status before reading the body as JSON or starting a download. */
export async function checkedResponse<R extends JsonResponse>(request: Promise<R>): Promise<R> {
  let response: R;
  try {
    response = await request;
  } catch {
    throw new ApiError(0, OFFLINE);
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { detail?: unknown; code?: unknown } | null;
    const message = typeof data?.detail === "string" ? data.detail : "Something went wrong. Please try again.";
    throw new ApiError(response.status, message, typeof data?.code === "string" ? data.code : undefined);
  }
  return response;
}

export async function call<R extends JsonResponse>(request: Promise<R>): Promise<Success<R>> {
  const response = await checkedResponse(request);
  try {
    return (await response.json()) as Success<R>;
  } catch {
    throw new ApiError(502, "We could not read the response. Please try again.");
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
