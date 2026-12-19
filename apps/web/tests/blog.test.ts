import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { rss } from "../src/blog/feeds";
import { renderPost } from "../src/blog/markdown";
import { readingMinutes, type PostMeta } from "../src/blog/meta";
import { StructuredData } from "../src/components/StructuredData";
import { BlogList } from "../src/components/views/BlogList";
import { BlogPost } from "../src/components/views/BlogPost";
import { blog, site } from "../src/content/site";

function article(markdown: string) {
  const { html, ...metadata } = renderPost(markdown, "first");
  const post: PostMeta = {
    slug: "first",
    title: "Teams & tools",
    description: "Choosing a tool for your team.",
    date: "2026-11-20",
    draft: false,
    tags: [{ slug: "teams", label: "Teams" }],
    ...metadata,
  };
  return { html, post };
}

describe("Markdown at build time", () => {
  it("makes unique heading targets and uses plain text for the main sections", () => {
    const { html, post } = article("## **Top**\n\n### Example\n\n## Top\n\n## Top 2\n\n## [Café](/) & tea");
    expect(post.headings).toEqual([
      { id: "section-top", label: "Top" },
      { id: "section-top-2", label: "Top" },
      { id: "section-top-2-2", label: "Top 2" },
      { id: "section-cafe-tea", label: "Café & tea" },
    ]);
    for (const heading of post.headings) expect(html).toContain(`<h2 id="${heading.id}" tabindex="-1"`);
    expect(html).toContain('<h3 id="section-example"');
    expect(html).toContain("<strong>Top</strong>");
  });

  it("counts the visible words once, excluding fenced code and link destinations", () => {
    const { post } = article("## Heading\n\n- One **two** [three](https://example.org/a/b/c)\n\n```\ncode block\n```");
    expect(post.wordCount).toBe(4);
    expect(readingMinutes(post)).toBe(1);
    expect(readingMinutes({ ...post, wordCount: 201 })).toBe(2);
  });

  it("prioritises a leading image and leaves later images lazy", () => {
    const { html, post } = article("![A **diagram**](/hero.png)\n\n![Details](more.png)");
    expect(post.shareImage).toEqual({ url: `${site.url}hero.png`, alt: "A diagram" });
    expect(html).toContain('alt="A diagram" loading="eager" fetchpriority="high"');
    expect(html).toContain('alt="Details" loading="lazy"');
  });

  it("makes horizontally scrollable code blocks and tables reachable by keyboard", () => {
    const { html } = article("```ts\nconst name = 'Ada';\n```\n\n| Name | Value |\n|---|---|\n| Name | Ada |");
    expect(html).toContain('<pre tabindex="0"><code class="language-ts">');
    expect(html).toContain('<table tabindex="0">');
  });

  it("preserves local, external and anchor links and escaped code examples", () => {
    const { html } = article("[Home](/#contact) [Other](https://example.org/) [Section](#top) `<strong>`");
    expect(html).toContain('href="/#contact"');
    expect(html).toContain('href="https://example.org/"');
    expect(html).toContain('href="#top"');
    expect(html).toContain("<code>&lt;strong&gt;</code>");
  });

  it.each([
    "# Duplicate page title",
    "> # Nested title",
    "<div>Raw block</div>",
    "A <b>raw</b> tag",
    "- [File](file:///manual.txt)",
    "> ![Picture](data:image/png;base64,abc)",
    "[Link](ftp://example.org/)",
    "[Link](ftp&colon;//example.org/)",
  ])("identifies the source file for unsupported Markdown %s", (body) => {
    expect(() => renderPost(body, "first")).toThrow("src/content/blog/first.md");
  });
});

describe("static blog navigation and metadata", () => {
  it("offers section navigation on longer posts and skips it on short posts", () => {
    const long = article("## One\n\n## Two\n\n## Three");
    const html = renderToStaticMarkup(createElement(BlogPost, long));
    expect(html).toContain(`aria-label="${blog.contents}"`);
    for (const { id } of long.post.headings) expect(html).toContain(`href="#${id}"`);
    expect(html).toContain('href="#top"');
    expect(renderToStaticMarkup(createElement(BlogPost, article("## One")))).not.toContain(blog.contents);
  });

  it("shows the selected topic, a way back to all posts, and a feed link", () => {
    const { post } = article("Short post");
    const html = renderToStaticMarkup(createElement(BlogList, { tag: post.tags[0], tags: post.tags, posts: [post] }));
    expect(html).toContain('href="/blog/tags/teams/" aria-current="page"');
    expect(html).toContain('href="/blog/"');
    expect(html).toContain('href="/blog/rss.xml"');
    expect(html).toContain(blog.readTime(readingMinutes(post)));
    expect(rss([post])).toContain("<title>Teams &amp; tools</title>");
  });

  it("uses the article image, reading time and word count in structured data", () => {
    const { post } = article("![Diagram](/cover.png)\n\nHello there");
    const html = renderToStaticMarkup(createElement(StructuredData, { route: { kind: "post", post } }));
    expect(html).toContain(`"image":"${site.url}cover.png"`);
    expect(html).toContain(`"wordCount":${post.wordCount}`);
    expect(html).toContain('"timeRequired":"PT1M"');
  });
});
