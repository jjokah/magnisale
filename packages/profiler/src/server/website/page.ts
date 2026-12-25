import { Parser } from "htmlparser2";

export interface ReadPage {
  title: string;
  text: string;
  links: { url: string; label: string }[];
}

const SKIP = new Set(["script", "style", "noscript", "template", "svg", "iframe", "object", "select", "textarea"]);
const INLINE = new Set(["a", "abbr", "b", "bdi", "cite", "code", "em", "font", "i", "mark", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u"]);
const SOCIAL = /(^|\.)(linkedin|facebook|instagram|x|twitter|youtube|tiktok|threads|pinterest|wa|whatsapp)\.(com|me|net)$/i;
const MAX_LINKS = 1000;
/** The parser slows down sharply on absurd nesting, which no real page has. */
const MAX_DEPTH = 1000;
const CHUNK = 32 * 1024;

const squash = (value: string) => value.replace(/\s+/g, " ").trim();

/** Turns HTML into plain text, keeping contact and social links that visitors only see as icons. */
export function readHtml(html: string, pageUrl: string): ReadPage {
  let title = "";
  let raw = "";
  let depth = 0;
  let skipping = 0;
  let inTitle = false;
  let jsonLd: string | null = null;
  let link: { href: string; label: string } | null = null;
  const descriptions = new Set<string>();
  const structured: string[] = [];
  const contacts = new Set<string>();
  const links = new Map<string, string>();

  const parser = new Parser({
    onopentag(name, attributes) {
      depth++;
      if (name === "script" && /^application\/ld\+json/i.test(attributes.type ?? "")) jsonLd = "";
      if (SKIP.has(name)) skipping++;
      if (skipping) return;
      if (name === "title") inTitle = true;
      else if (name === "meta" && /^(description|og:description|og:site_name)$/i.test(attributes.name ?? attributes.property ?? "")) {
        descriptions.add(squash(attributes.content ?? ""));
      } else if (name === "a" && attributes.href) link = { href: attributes.href, label: attributes["aria-label"] ?? "" };
      else if (name === "img" && attributes.alt) raw += ` ${attributes.alt} `;
      if (!INLINE.has(name)) raw += "\n";
    },
    ontext(text) {
      if (jsonLd !== null) jsonLd += text;
      if (skipping) return;
      if (inTitle) title += text;
      else {
        raw += text;
        if (link) link.label += text;
      }
    },
    onclosetag(name) {
      depth--;
      if (name === "script" && jsonLd !== null) {
        structured.push(jsonLd);
        jsonLd = null;
      }
      if (SKIP.has(name)) {
        skipping = Math.max(0, skipping - 1);
        return;
      }
      if (name === "title") inTitle = false;
      if (name === "a" && link) {
        keepLink(link.href, squash(link.label));
        link = null;
      }
      if (!INLINE.has(name)) raw += "\n";
    },
  });

  function keepLink(href: string, label: string) {
    let url: URL;
    try {
      url = new URL(href.trim(), pageUrl);
    } catch {
      return;
    }
    if (url.protocol === "mailto:" || url.protocol === "tel:") contacts.add(url.href.split("?")[0]!);
    else if (url.protocol === "http:" || url.protocol === "https:") {
      if (SOCIAL.test(url.hostname)) contacts.add(url.href);
      url.hash = "";
      if (links.size < MAX_LINKS && !links.has(url.href)) links.set(url.href, label);
    }
  }

  for (let at = 0; at < html.length && depth < MAX_DEPTH; at += CHUNK) parser.write(html.slice(at, at + CHUNK));
  parser.end();

  // Repeated lines are menus and footers, which say nothing the second time.
  const seen = new Set<string>();
  const lines = raw.split("\n").map(squash).filter((line) => line && !seen.has(line) && seen.add(line));
  const text = [
    ...[...descriptions].filter(Boolean),
    ...lines,
    ...[...contacts].slice(0, 30).map((href) => `Link: ${href}`),
    ...structured.slice(0, 5).map((json) => `Structured data: ${squash(json).slice(0, 3000)}`),
  ].join("\n");

  return { title: squash(title), text, links: [...links].map(([url, label]) => ({ url, label })) };
}

/** Most useful first. A page scores by the first rule its address or label matches. */
const TOPICS = [
  /about|who-we-are|our-story|company/i,
  /service|product|solution|what-we-do|offering|shop|menu/i,
  /contact|location|get-in-touch/i,
  /team|people|leadership|founder/i,
  /case-stud|portfolio|our-work|projects|client|testimonial/i,
  /pricing|price|plans|faq/i,
  /mission|values|career|award|certif/i,
];
const IGNORE = /\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|pptx?|mp[34]|xml|json|ics)$|login|log-in|signin|sign-in|signup|sign-up|register|account|cart|checkout|privacy|terms|cookie|policy|\/tag\/|\/category\/|\/author\/|wp-(admin|json|content)/i;

export const siteOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");

/** The pages of the same site most likely to describe the business, one per topic first. */
export function choosePages(homeUrl: string, links: ReadPage["links"], limit: number): string[] {
  const home = new URL(homeUrl);
  const path = (url: URL) => url.pathname.replace(/\/+$/, "") || "/";
  const byTopic = new Map<number, string[]>();
  const seen = new Set([path(home), "/"]);

  for (const link of links) {
    const url = new URL(link.url);
    if (siteOf(url.href) !== siteOf(homeUrl) || url.search || IGNORE.test(url.pathname) || seen.has(path(url))) continue;
    seen.add(path(url));
    const words = `${url.pathname} ${link.label.replace(/\s+/g, "-")}`;
    const topic = TOPICS.findIndex((rule) => rule.test(words));
    if (topic < 0) continue;
    byTopic.set(topic, [...(byTopic.get(topic) ?? []), url.href]);
  }

  const topics = [...byTopic.entries()].sort(([a], [b]) => a - b).map(([, urls]) =>
    // /services before /services/one-of-many.
    urls.sort((a, b) => a.split("/").length - b.split("/").length),
  );
  const chosen: string[] = [];
  for (let round = 0; chosen.length < limit && topics.some((urls) => urls[round]); round++) {
    for (const urls of topics) if (urls[round] && chosen.length < limit) chosen.push(urls[round]!);
  }
  return chosen;
}
