import { lookup as systemLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import ipaddr from "ipaddr.js";

export type FetchFailure = "blocked" | "unreachable" | "status" | "not-html" | "too-large" | "redirects";

export class PageFetchError extends Error {
  constructor(readonly reason: FetchFailure) {
    super(`Could not fetch the page: ${reason}`);
    this.name = "PageFetchError";
  }
}

export interface FetchedPage {
  /** Where the page was finally found, after redirects. */
  url: string;
  html: string;
}

export type FetchPage = (url: string) => Promise<FetchedPage>;

/**
 * True only for ordinary public internet addresses. Everything with a special
 * meaning is refused: loopback, private and link-local ranges (which include
 * cloud metadata servers), carrier NAT, multicast, and the IPv6 forms that
 * carry an IPv4 address inside them.
 */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  const parsed = ipaddr.process(address);
  if (parsed.range() !== "unicast") return false;
  // Global IPv6 is allocated from 2000::/3 only.
  return parsed.kind() === "ipv4" || (parsed as ipaddr.IPv6).match(ipaddr.IPv6.parse("2000::"), 3);
}

export interface PageFetcherOptions {
  userAgent: string;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /** The rest exist for tests, which serve pages from this machine. */
  isAllowedAddress?: (address: string) => boolean;
  allowedPorts?: string[];
  lookup?: typeof systemLookup;
}

/**
 * Fetches web pages at addresses that customers choose. The address is checked
 * at the moment of connecting, on every redirect, and the connection uses the
 * very address that was checked. A name that changes its answer between a check
 * and a request therefore gains nothing.
 */
export function createPageFetcher({
  userAgent,
  maxBytes = 2 * 1024 * 1024,
  timeoutMs = 10_000,
  maxRedirects = 5,
  isAllowedAddress = isPublicAddress,
  allowedPorts = ["", "80", "443"],
  lookup = systemLookup,
}: PageFetcherOptions): FetchPage {
  const checkedLookup: LookupFunction = (hostname, options, callback) => {
    lookup(hostname, { ...options, all: true }, (error, result) => {
      const addresses = result as unknown as LookupAddress[];
      if (error) return callback(error, "", 0);
      if (!addresses.length || !addresses.every((entry) => isAllowedAddress(entry.address))) {
        return callback(new PageFetchError("blocked"), "", 0);
      }
      if (options.all) return callback(null, addresses);
      return callback(null, addresses[0]!.address, addresses[0]!.family);
    });
  };

  function check(url: URL): void {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const literal = isIP(host) !== 0;
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password ||
      !allowedPorts.includes(url.port) ||
      // Node connects to a literal address without a lookup, so check it here.
      (literal && !isAllowedAddress(host)) ||
      (!literal && !host.includes("."))
    ) {
      throw new PageFetchError("blocked");
    }
  }

  function open(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
    return new Promise((resolve, reject) => {
      const send = url.protocol === "https:" ? httpsRequest : httpRequest;
      const request = send(url, {
        // A fresh connection each time, so the check above always runs.
        agent: false,
        lookup: checkedLookup,
        signal,
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xhtml+xml",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en;q=1, *;q=0.5",
        },
      });
      request.once("response", resolve);
      request.once("error", reject);
      request.end();
    });
  }

  return async (address) => {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      let url = new URL(address);
      for (let hop = 0; hop <= maxRedirects; hop++) {
        check(url);
        const response = await open(url, signal);
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.destroy();
          url = new URL(response.headers.location, url);
          continue;
        }
        try {
          if (status !== 200) throw new PageFetchError("status");
          const type = response.headers["content-type"] ?? "";
          if (!/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(type)) throw new PageFetchError("not-html");
          const body = await readBody(response, maxBytes);
          url.hash = "";
          return { url: url.href, html: decode(body, type) };
        } finally {
          response.destroy();
        }
      }
      throw new PageFetchError("redirects");
    } catch (error) {
      // The cause can name internal hosts, so callers see only the reason.
      throw error instanceof PageFetchError ? error : new PageFetchError("unreachable");
    }
  };
}

/** Counts bytes after decompression, so a small compressed bomb is cut off too. */
async function readBody(response: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const encoding = (response.headers["content-encoding"] ?? "identity").trim().toLowerCase();
  let stream: Readable = response;
  if (encoding !== "identity" && encoding !== "") {
    const decompress =
      encoding === "gzip" || encoding === "x-gzip" ? createGunzip()
      : encoding === "br" ? createBrotliDecompress()
      : encoding === "deflate" ? createInflate()
      : null;
    if (!decompress) throw new PageFetchError("not-html");
    response.once("error", (error) => decompress.destroy(error));
    response.once("aborted", () => decompress.destroy(new Error("aborted")));
    stream = response.pipe(decompress);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) throw new PageFetchError("too-large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function decode(body: Buffer, contentType: string): string {
  const declared =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString("latin1"))?.[1];
  try {
    return new TextDecoder(declared ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}
