# Magnisale website and platform audit

This review covers the marketing site, customer platform, API, account and profile storage, and the local serving configuration. The baseline was commit `1c11847`. The baseline measurements used local builds and disposable test data. Production checks are separate from these measurements.

## What changed

| Area | Finding | Implemented change |
| --- | --- | --- |
| Organisation access | A company membership was sufficient for several owner actions. A stale tab could also submit an edit with a different account's cookie. | The server requires ownership for changes and full exports. The browser binds requests to the company on screen, scopes cached profiles by company and synchronises account changes across tabs. An unexpected company returns 409. |
| Private data | Personal responses lacked consistent cache controls. Exports could omit the logo or combine reads taken at different times. | API responses use private, no-store caching. The owner download uses a single database snapshot and includes the stored PNG. The app checks the response before offering a download. |
| Account recovery | Existing reset links could survive a password change. An unconfigured production mailer could report apparent success. | New reset identifiers are hashed. A completed reset invalidates other outstanding links. Missing SMTP configuration now produces the same unavailable response for every address. |
| Authentication and writes | The development secret could meet the production length check. Some configuration and request limits were less strict than intended. | Production checks the secret and platform origin. Writes validate the browser origin when supplied. Larger body limits apply only to upload and field-edit methods. Newly stored OAuth access and refresh tokens are encrypted. |
| Data integrity | Concurrent onboarding, renaming and deletion could leave conflicting state. | Membership creation and onboarding consent share a transaction. Deletion locks the organisation before checking its name and removes pending verification records. |
| Public site | The initial page loaded React for a small set of interactions. A broken link showed the homepage. | Static rendering with small scripts, keyboard-operable sample approvals, a native mobile menu and a dedicated 404 page with recovery links. No example sends a message. |
| Enquiries | Incomplete details and delivery failures were difficult to resolve. | Field-specific feedback, keyboard focus on the first error, repeat-submit protection, a retry path that keeps the message, an email fallback and a Web3Forms disclosure. |
| Articles | Long posts lacked section navigation. The renderer allowed raw HTML in article bodies. | Desktop and mobile contents lists, heading anchors, reading estimates, topic filters and build-time checks for HTML and link protocols. |
| Profiler | Finding a blank field meant scrolling through up to 40 fields. Saving one value triggered another full read. | Search, missing-only filtering, per-section counts, mobile navigation, visible-field copying and a keyboard-accessible editor. The client merges confirmed edits. Unchanged values skip the database update. |
| Hosting | A missing asset could receive a long-lived cache policy or return the app shell. | Caddy and Cloudflare reserve immutable caching for assets present in the build. The website uses a build-generated content security policy and a response header to prevent framing. |

## Measurements

| Local production build | Before | After |
| --- | ---: | ---: |
| Homepage JavaScript, including inline scripts | 249.1 kB | 5.8 kB |
| External JavaScript requests on initial homepage load | 7 | 1 |
| Initial Profiler route chunk, gzip | 30.82 kB | 9.86 kB |
| Extra profile reads after one ordinary field save | 1 | 0 |
| Advisories reported by `pnpm audit` | 9 | 0 |

Homepage sizes sum the uncompressed browser-requested scripts and executable inline code at a desktop viewport before scrolling. They exclude structured data, CSS, fonts and HTML. The Profiler number is the individual route chunk. Its first edit loads the editor and dialog code on demand. These measurements do not establish production page speed or conversion rates.

The dependency findings included development and build tools. The lockfile and targeted overrides update cross-spawn, minimatch, ws, css-what and a transitive esbuild. Revisit the overrides when their parent packages adopt patched releases.

## Verification

- `pnpm test` passed all 151 tests across eight suites with an isolated PostgreSQL 17 instance. Type checks, lint, all four production builds and the dependency audit passed.
- Local Chrome checks covered desktop and mobile layouts from 320 to 1440 pixels, keyboard and reduced-motion behaviour, native form submission, simulated failure and retry, articles and recovery from missing links.
- A disposable account exercised sign-up, sign-in, cross-tab sign-out, editing, search, copying, logo upload, renaming, JSON download, deletion cancellation and confirmed deletion. The download contained the edited profile and logo.
- Automated axe checks found no violations across 17 sampled page and dialog states after fixes. Screen-reader testing and physical-device checks remain useful.
- Local Caddy and Cloudflare Workers previews verified response headers, route fallback, 404 statuses and caching for present and missing assets.

## Release follow-up

- The [privacy notice](apps/platform/src/content/privacy.ts) covers both the website and Profiler. It describes the current fields, providers and backup schedule. The shared effective date is recorded for new agreements. The review did not certify legal compliance.
- The sign-in and recovery screens reflect server configuration. The [hosting runbook](infra/README.md) covers the steps to verify actual delivery and authentication.
- The deployment checks for older Google grants after the new API passes its health check. The upgrade uses the existing authentication secret, skips previously encrypted fields and can be repeated. The administrative command was exercised against disposable data.
- Platform releases now validate Caddy, keep temporary deployment credentials out of builds and restore the previous image tags and environment on a failed health check. Rollback was exercised with simulated failures. A restore drill on a separate disk and field measurements on real mobile networks remain useful operational follow-ups.

## Production checks on 19 December 2026

- [The release workflow](https://github.com/jjokah/magnisale/actions/runs/50476955190) passed both production deployments. The VM reported the Google token storage upgrade completed. Its daily snapshot schedule is attached to the platform disk, with 14-day retention.
- The deployed enquiry form returned success. The matching test message arrived in the intended inbox. Both public privacy links pointed to the current notice.
- The API health check returned 200. Private responses and existing hashed files carried the expected cache headers. A missing platform script returned 404 with a four-hour CDN cache lifetime. Caddy now explicitly sets `no-store` on error responses.
- After [the follow-up release](https://github.com/jjokah/magnisale/actions/runs/50478259154), a fresh missing script returned 404 with `no-store` and Cloudflare reported a cache bypass. A live Google sign-in returned to the onboarding screen. No organisation details or consent were submitted. The shared Google project’s branding was left unchanged.
