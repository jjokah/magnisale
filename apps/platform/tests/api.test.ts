import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The browser client is constructed when its module loads.
vi.stubGlobal("window", { location: { origin: "https://app.example.test" } });
vi.stubGlobal("BroadcastChannel", undefined);
const { ApiError, api, call, checkedResponse, companyApi } = await import("../src/lib/api");
const { ME_KEY, queryClient } = await import("../src/lib/query");

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  queryClient.clear();
});

describe("platform request boundaries", () => {
  it("includes the expected organisation even for a write started after another tab changes accounts", async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    const first = companyApi("company-A");
    await companyApi("company-B").profile.$get();
    await first.company.$patch({ json: { name: "Updated" } });
    await first.company["export.json"].$get();
    await api.account.me.$get();
    const headers = fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers));
    expect(headers.map((h) => h.get("x-magnisale-company"))).toEqual(["company-B", "company-A", "company-A", null]);
    expect(headers[1]?.get("x-magnisale-csrf")).toBe("1");
    expect(fetchMock.mock.calls[1]?.[1]?.credentials).toBe("same-origin");
  });

  it("keeps conflict details for the session handler and never downloads a failed response", async () => {
    const error = Response.json({ detail: "Company changed", code: "COMPANY_CHANGED" }, { status: 409 });
    await expect(checkedResponse(Promise.resolve(error))).rejects.toMatchObject({
      status: 409, code: "COMPANY_CHANGED", message: "Company changed",
    });
  });

  it("gives a readable error for offline and non-JSON responses", async () => {
    await expect(call(Promise.reject(new TypeError("Network error")))).rejects.toMatchObject({ status: 0 });
    for (const status of [200, 502]) {
      const response = Promise.resolve(new Response("<html>Proxy</html>", { status }));
      await expect(call(response)).rejects.toMatchObject({ name: "ApiError", status: 502 });
    }
  });

  it("clears the session and all cached profiles when an authenticated request expires", async () => {
    queryClient.setQueryData(ME_KEY, { user: { id: "me" } });
    queryClient.setQueryData(["profile", "company-A"], { private: true });
    await expect(queryClient.fetchQuery({
      queryKey: ["protected"],
      queryFn: () => { throw new ApiError(401, "Sign in"); },
    })).rejects.toBeInstanceOf(ApiError);
    expect(queryClient.getQueryData(ME_KEY)).toBeNull();
    expect(queryClient.getQueriesData({ queryKey: ["profile"] })).toHaveLength(0);
  });
});
