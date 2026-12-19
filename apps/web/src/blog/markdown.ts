// Build-time only. Validate the Markdown tokens before any article HTML
// reaches the page, including links inside lists, quotes and tables.
import { Marked } from "marked";
import { postPath } from "../routes";
import { absolute } from "./head";
import type { PostMeta } from "./meta";

function escape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderPost(markdown: string, slug: string) {
  const postUrl = absolute(postPath(slug));
  const fail = (reason: string): never => {
    throw new Error(`src/content/blog/${slug}.md: ${reason}`);
  };
  const headings: PostMeta["headings"] = [];
  const ids = new Set<string>();
  let shareImage: PostMeta["shareImage"];
  let wordCount = 0;

  // Prefix article IDs so a heading such as "Top" cannot shadow page controls.
  function headingId(label: string) {
    const slug = label.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    const base = `section-${slug || "heading"}`;
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    return id;
  }

  const marked: Marked = new Marked({
    gfm: true,
    renderer: {
      heading({ depth, tokens }) {
        const label = this.parser.parseInline(tokens, this.parser.textRenderer).replace(/&amp;/g, "&").trim();
        if (!label) fail("give each heading a title");
        const id = headingId(label);
        if (depth === 2) headings.push({ id, label });
        return `<h${depth} id="${id}" tabindex="-1" class="scroll-mt-4">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      image(token) {
        const { href, title, tokens } = token;
        const text = this.parser.parseInline(tokens, this.parser.textRenderer);
        // A MIME type in a legacy post is not an image description.
        const alt = /^image\/[\w.+-]+$/i.test(text) ? "" : text;
        shareImage ??= { url: new URL(href, postUrl).href, alt };
        const titleAttr = title ? ` title="${escape(title)}"` : "";
        const loading = lead === token ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
        return `<img src="${escape(href)}" alt="${escape(alt)}"${titleAttr} ${loading} decoding="async" referrerpolicy="no-referrer" />`;
      },
    },
  });

  const tokens = marked.lexer(markdown);
  const first = tokens.find((token) => token.type !== "space");
  const lead = first?.type === "paragraph" ? first.tokens?.[0] : undefined;

  marked.walkTokens(tokens, (token) => {
    if (token.type === "html") fail("use Markdown instead of raw HTML, or put examples in code fences");
    if (token.type === "heading" && token.depth === 1) fail("start headings at ## so the post title is the only h1");
    if (token.type === "link" || token.type === "image" || token.type === "def") {
      const href: string = token.href;
      const url = URL.parse(href, postUrl);
      // Do not let browser character references change the scheme after validation.
      const encodedScheme = /&(?:#|[a-z0-9]+;)/i.test(href.split(/[/?]/, 1)[0]);
      if (!href.trim() || encodedScheme || !url || !["https:", "http:"].includes(url.protocol)) {
        fail("use a relative path or an HTTP(S) URL for links and images");
      }
    }
    // Count leaf words once, excluding Markdown syntax, link destinations and fenced examples.
    if ((token.type === "text" && !token.tokens) || token.type === "codespan") {
      wordCount += token.text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
    }
  });

  // Both elements can scroll horizontally on phones. Raw HTML is rejected
  // above, so these tags come only from Marked's fenced code and table output.
  const html = marked.parser(tokens).replace(/<(pre|table)>/g, '<$1 tabindex="0">');
  return { html, headings, wordCount, shareImage };
}
