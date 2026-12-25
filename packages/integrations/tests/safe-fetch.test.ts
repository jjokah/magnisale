import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPageFetcher, isPublicAddress, type PageFetcherOptions } from "../src/index.js";

const html = { "content-type": "text/html; charset=utf-8" };
const routes: Record<string, RequestListener> = {
  "/": (_req, res) => res.writeHead(200, html).end("<h1>Acme</h1>"),
  "/moved": (_req, res) => res.writeHead(302, { location: "/#top" }).end(),
  "/loop": (_req, res) => res.writeHead(302, { location: "/loop" }).end(),
  "/to-metadata": (_req, res) => res.writeHead(302, { location: "http://169.254.169.254/latest" }).end(),
  "/to-internal-name": (_req, res) => res.writeHead(302, { location: `http://internal.test:${port}/` }).end(),
  "/to-file": (_req, res) => res.writeHead(302, { location: "file:///etc/passwd" }).end(),
  "/pdf": (_req, res) => res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF"),
  "/gone": (_req, res) => res.writeHead(404, html).end("no"),
  "/gzip": (_req, res) => res.writeHead(200, { ...html, "content-encoding": "gzip" }).end(gzipSync("<p>small</p>")),
  "/bomb": (_req, res) => res.writeHead(200, { ...html, "content-encoding": "gzip" }).end(gzipSync("a".repeat(500_000))),
  "/endless": (_req, res) => {
    res.writeHead(200, html);
    const timer = setInterval(() => res.write("x"), 20);
    res.on("close", () => clearInterval(timer));
  },
  "/latin": (_req, res) => res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" }).end(Buffer.from("caf\xe9", "latin1")),
};

let server: Server;
let port: number;
let hits: string[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    hits.push(req.url!);
    routes[req.url!]!(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const HOSTS: Record<string, string> = { "acme.test": "127.0.0.1", "internal.test": "10.0.0.5" };
const lookup = ((host: string, _options: unknown, callback: (e: Error | null, a: unknown) => void) =>
  callback(null, [{ address: HOSTS[host], family: 4 }])) as unknown as PageFetcherOptions["lookup"];

/** Treats this machine as the public internet, and nothing else beyond the usual rules. */
const fetcher = (options: Partial<PageFetcherOptions> = {}) =>
  createPageFetcher({
    userAgent: "test",
    lookup,
    allowedPorts: [String(port)],
    isAllowedAddress: (a) => a === "127.0.0.1" || isPublicAddress(a),
    ...options,
  });
const page = (path: string) => `http://acme.test:${port}${path}`;
const reason = (value: string) => expect.objectContaining({ reason: value });

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "104.16.1.1", "2606:4700::1111"])("allows %s", (a) => expect(isPublicAddress(a)).toBe(true));
  it.each([
    "127.0.0.1", "0.0.0.0", "10.1.2.3", "172.18.0.2", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1",
    "255.255.255.255", "192.0.2.1", "198.18.0.1", "::", "::1", "fe80::1", "fc00::1", "fd20:ce::254", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "::127.0.0.1", "64:ff9b::a9fe:a9fe", "64:ff9b:1::a00:1", "2002:7f00:1::", "2001:db8::1", "4000::1", "nonsense",
  ])("refuses %s", (a) => expect(isPublicAddress(a)).toBe(false));
});

describe("createPageFetcher", () => {
  it("fetches a page and reports where it was found", async () => {
    expect(await fetcher()(page("/moved"))).toEqual({ url: page("/"), html: "<h1>Acme</h1>" });
    expect((await fetcher()(page("/gzip"))).html).toBe("<p>small</p>");
    expect((await fetcher()(page("/latin"))).html).toBe("café");
  });

  it.each([
    "http://localhost/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:10.0.0.1]/",
    "http://169.254.169.254/", "https://user:pass@example.com/", "https://example.com:5432/", "ftp://example.com/", "http://postgres/",
  ])("refuses %s before connecting", async (url) => {
    await expect(createPageFetcher({ userAgent: "test", lookup })(url)).rejects.toEqual(reason("blocked"));
  });

  it("refuses a public name that points at this machine", async () => {
    hits = [];
    await expect(fetcher({ isAllowedAddress: isPublicAddress })(page("/"))).rejects.toEqual(reason("blocked"));
    expect(hits).toEqual([]);
  });

  it("refuses a name when any of its addresses is private", async () => {
    const mixed = ((_h: string, _o: unknown, callback: (e: null, a: unknown) => void) =>
      callback(null, [{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.5", family: 4 }])) as unknown as PageFetcherOptions["lookup"];
    await expect(fetcher({ lookup: mixed })(page("/"))).rejects.toEqual(reason("blocked"));
  });

  it("checks the name again on every connection", async () => {
    let calls = 0;
    const rebinding = ((_h: string, _o: unknown, callback: (e: null, a: unknown) => void) =>
      callback(null, [{ address: calls++ === 0 ? "127.0.0.1" : "10.0.0.5", family: 4 }])) as unknown as PageFetcherOptions["lookup"];
    await expect(fetcher({ lookup: rebinding })(page("/moved"))).rejects.toEqual(reason("blocked"));
    expect(calls).toBe(2);
  });

  it.each(["/to-metadata", "/to-internal-name", "/to-file"])("refuses the redirect %s", async (path) => {
    await expect(fetcher({ allowedPorts: ["", String(port)] })(page(path))).rejects.toEqual(reason("blocked"));
  });

  it("limits redirects, size, time and type", async () => {
    await expect(fetcher()(page("/loop"))).rejects.toEqual(reason("redirects"));
    await expect(fetcher({ maxBytes: 100_000 })(page("/bomb"))).rejects.toEqual(reason("too-large"));
    await expect(fetcher({ timeoutMs: 200 })(page("/endless"))).rejects.toEqual(reason("unreachable"));
    await expect(fetcher()(page("/pdf"))).rejects.toEqual(reason("not-html"));
    await expect(fetcher()(page("/gone"))).rejects.toEqual(reason("status"));
  });
});
