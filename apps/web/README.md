# Magnisale website

The website for **Magnisale**: AI agents and automated workflows for businesses in Nigeria.

Astro renders the home page and blog to static HTML using React components and Tailwind CSS v4. Visitors can send enquiries through [Web3Forms](https://web3forms.com), WhatsApp or email.

The look, type, components and voice follow the **Magnisale Design System 1.1**. When the two disagree, the design system is right and the site should change.

## Before going live

Each of these is a field in `src/content/site.ts`. Until it is filled in, the part of the page that needs it stays hidden, so nothing half-finished ships.

| Field | What it switches on |
|---|---|
| `site.whatsapp` | Your number, digits only in international format (`2348012345678`). Turns on every "Chat on WhatsApp" button and the footer link. |
| `site.formKey` | A Web3Forms access key, created with the inbox that should receive enquiries. Turns on the enquiry form in the contact section. Without it, that section offers email instead. |
| `src/content/blog/*.md` | The first published post. Turns on the Blog link (main nav, phone menu and footer), the `/blog/` pages, the RSS feed and the blog's entries in the sitemap. |

Check the list of tools, FAQ answers and blog copy marked `TO CONFIRM` or `TO ADD` in `site.ts`. The Web3Forms access key is visible in the form markup. Confirm domain restrictions and the destination inbox with the form provider. If the provider changes, update the content security policy in `astro.config.mjs` too.

## Writing a blog post

Each post is one Markdown file in `src/content/blog/`. The filename is the address: `src/content/blog/whatsapp-order-questions.md` is published at `/blog/whatsapp-order-questions/`. Use lowercase words joined by hyphens. `tags` is reserved.

A post starts with a few fields between `---` lines:

```md
---
title: "Answering WhatsApp order questions with an AI agent"
description: "One sentence. Used on the blog index, in search results and in the RSS feed."
date: 2026-11-20
tags: [Customer support, WhatsApp]
draft: true
---
```

| Field | |
|---|---|
| `title` | Required. The post's heading and page title. |
| `description` | Required. One sentence, used on the post's card, as the meta description and in the feed. |
| `date` | Required, as `YYYY-MM-DD`. Posts are listed newest first. |
| `tags` | Optional. Write each one in sentence case, as it should appear. Each tag gets a page at `/blog/tags/<tag>/`. |
| `draft` | Optional. `true` shows the post in `pnpm dev:web` only and keeps it out of the build entirely. |

- Start headings at `##`. Three or more second-level headings create a linked table of contents. Reading time uses 200 words per minute.
- Use Markdown with relative paths or HTTP(S) links. Raw HTML and other link protocols fail the build. Put HTML examples in fenced code blocks.
- Images go in `public/blog/<slug>/` and are linked as `/blog/<slug>/photo.jpg`, with alt text.
- `src/content/blog/example.md` is a draft that shows every format: headings, lists, quotes, links, code, tables and images. Copy it to start a post, then run `pnpm dev:web` and open `/blog/` to preview.
- A mistake in a post, such as a missing title, a date in the wrong format or a `#` heading, stops the build with a message naming the file. Nothing broken goes live.
- To publish, merge to `main`. The site rebuilds, and the post appears on `/blog/`, in `/blog/rss.xml` and in `/sitemap.xml`.

## Structure

```
astro.config.mjs        Static output, trailing slashes, React and Tailwind
public/                 Served as-is: favicon, social image, robots.txt
src/
  content/site.ts       Every word on the site. Edit copy here.
  content/blog/         Blog posts, one Markdown file each
  content.config.ts     The rules for a post's frontmatter
  styles.css            The site's own styles, on top of the shared design system
  layouts/Layout.astro  The page shell: head tags, nav, footer
  pages/                One file per address, plus the RSS feed and the sitemap
  components/
    Home.astro          The home page's sections, in order
    sections/           Nav, Hero, WorkflowExample, Tools, Solutions, Process,
                        Privacy, Faq, Contact, Footer, MobileCta
    views/              BlogList, BlogPost
  blog/                 posts.ts, markdown.ts (validation and rendering),
                        meta.ts (types and dates), head.ts, feeds.ts
  navigation.ts         The main nav, plus Blog once there is a post
  scripts/              navigation.ts, workflow.ts, contact.ts
```

Small browser scripts enhance the native menu and enquiry form, highlight the current section and run the example workflows. The demo uses fictional data and keeps approvals inside the page. React runs at build time.

## Commands

From the repo root:

```bash
pnpm install
pnpm dev:web                           # develop at http://localhost:4321
pnpm --filter @magnisale/web test      # blog and enquiry regression tests
pnpm --filter @magnisale/web build     # build into apps/web/dist
pnpm --filter @magnisale/web preview   # serve the built site
```

## Working with the design system

- **Tokens** are the `@theme` block in `packages/ui/theme.css`, copied from the design system's Tokens board and shared with the platform. Tailwind's default colours, type sizes, radii and shadows are switched off, so only design-system values exist as utilities (`bg-action`, `text-fg-muted`, `rounded-lg`, `shadow-sm`).
- **Type** uses the classes `t-display`, `t-h1` to `t-h4`, `t-lede` and `t-eyebrow`. Heading sizes are fluid (`clamp()`), scaling between the phone and desktop sizes. Section titles use `t-h1`.
- **Surfaces** (new in 1.1): `.card` for raised surfaces with a hover state, `.hero` for the glow and dot grid, `.band-dark` and `.band-blue` for full-width sections, `shadow-glow` for the hero example only.
- **Motion** (new in 1.1): `.reveal` plays once on load (above the fold); `.reveal-scroll` rises in as it scrolls into view, in CSS alone, where the browser supports scroll-driven animation. Both respect reduced motion. The hero example plays only when motion is allowed, and has a pause button.
- **Forms** (new in 1.1): `.field` wraps a label and an `.input`; inputs are 48 px tall with 16 px text.
- **Spacing** uses the 4 px base. Use steps 1, 2, 3, 4, 5, 6, 8, 10, 12, 16 and 24 only.
- **Colour**: one blue primary action per screen. Lime appears once per surface, on blue or ink only, never as text on white.
- **Icons** are [Lucide](https://lucide.dev), stroke 1.75 at 24 px.
- **Copy**: sentence case, "we" and "you", British spelling, outcome first, "AI agents" not "bots", and only numbers we can stand behind.

## Fonts

Three self-hosted files in `packages/ui/fonts/`, all under the SIL Open Font License (`OFL.txt`). `theme.css` also defines size-matched Arial fallbacks for Exo 2 and DM Sans, so text keeps its line breaks while the fonts load.

- **Exo 2** (variable) for headings and the wordmark
- **DM Sans** (variable) for body and interface text
- **JetBrains Mono** (500 only) for eyebrows and labels

## Deploy

The site is a static **Cloudflare Worker** at `magnisale.com`, configured in `wrangler.jsonc`. `.github/workflows/deploy.yml` builds `apps/web` and publishes its `dist/` whenever the site, the shared UI or the lockfile changes on `main`. First-time setup is in [infra/README.md](../../infra/README.md).

- `pnpm --filter @magnisale/web preview:cloudflare` serves the last build on Cloudflare's runtime, on port 4322.
- `public/_headers` sets response headers. Astro appends cache rules for the built assets to `dist/_headers`. The page policy uses hashes for the scripts and styles emitted at build time.
- `dist/404.html` gives visitors a way back to the homepage or contact section and carries a `noindex` directive.
