# MovieMonk AI SEO recovery implementation and audit

The approved frontend changes are on `fix/google-seo-recovery`, based on `d8d3201`. The production observations below are from the December 9, 2026 pre-implementation audit. The implementation results are from local builds and browser fixtures.

## Search Console and production evidence

The owner’s Search Console export lists the canonical homepage as the single affected URL on all 82 recorded days from September 14 through December 4, 2026, under **All known pages**. The last recorded crawl was November 22. The exact indexing exclusion category and Google-selected canonical remain unverified. The affected-page history began before the October 23 SEO commits, so those commits cannot explain when the issue first appeared in this export. The December 9 Rich Results Test fetched the homepage successfully and detected one valid Software Apps item with a non-critical warning. [Shared Rich Results Test](https://search.google.com/test/rich-results/result?id=HMPmGQ4itMixEdVeZcZ5qA)

The live baseline served identical initial HTML for the homepage, successful entity pages, utility routes and unknown URLs. Missing and unknown URLs still returned 200. Successful entity renders supplied an entity canonical alongside duplicate homepage metadata. One invalid numeric movie probe showed a not-found view with indexable metadata after its API returned 502. The [recovery plan](SEO_RECOVERY_PLAN.md) records the full production baseline, Git history and original severity assessment.

## Implemented changes

| Area | Implementation |
| --- | --- |
| Homepage rendering | The React/Vite build renders a visible heading, discovery description and crawlable links. That introduction stays in the prerendered document for visitors without JavaScript. Once React takes over, the interactive homepage shows the existing search controls, hero and discovery rails without an added section. |
| Metadata | A single route-level owner updates the build-generated tags in place. The homepage keeps the same canonical, title, description, robots, social metadata and JSON-LD across the handoff. Public entity shells start neutral and only get entity metadata when the visible data matches the requested entity. Utility routes emit one noindex directive, including search, sign-in, OAuth callback, onboarding, settings, watchlists and both share formats. Preview builds retain noindex and omit site verification tags. |
| Routing | Scoped Vercel rewrites deliver the matching shells and let Vercel serve the generated custom 404 for unmatched page paths. The React router renders the same 404 view for client-side misses. Vercel’s trailing-slash policy is 308 and the client parser accepts slash variants. Old homepage links with a nonempty query use temporary redirects to search or a valid typed person route. Existing security headers and robots.txt groups remain in place. [Vercel rewrite documentation](https://vercel.com/docs/routing/rewrites), [Vercel custom 404 documentation](https://vercel.com/docs/routing/custom-404-pages) |
| Entity failures | An explicit API 404 with an application-level absence code renders a missing state and noindex. Temporary and ambiguous failures produce a retry view with neutral metadata. A numeric route still starts at HTTP 200 because static hosting cannot resolve its underlying entity. The live backend’s 502 for the invalid movie probe therefore remains ambiguous. |
| Sitemap and links | The same manifest drives the homepage links and a deterministic sitemap of four URLs. It includes the homepage and three representative entities whose public content was verified during the audit. This replaces the 61-entry live trending list and removes the build-time TMDB dependency. Discovery posters and known-work links in person profiles preserve ordinary client navigation and work as real links. |
| Structured data | Homepage WebSite and WebApplication use stable identifiers. Movie, TV and Person markup use canonical identifiers and match the page. Third-party aggregate ratings were removed from the markup while displayed ratings remain. JSON-LD serialization escapes raw-text script delimiters. |
| Regression coverage | Added route and sitemap Jest tests, generated-file checks in frontend CI, and browser smoke assertions for the JS-disabled homepage, unique homepage metadata and sign-in exclusion. Removed Helmet so there is one metadata owner. The build now uses root-relative assets on Vercel and in CI. |

The main implementation files are `scripts/prerender-seo.tsx`, `components/PublicPageContent.tsx`, `lib/pageSeo.ts`, `components/SeoHead.tsx`, `lib/routeState.ts`, `vercel.json` and `config/public-seo.json`.

## Validation results

| Check | Local result |
| --- | --- |
| Runtime and install | Official **Node 22.24.0**, verified against the published archive checksum. Clean `npm ci` succeeded in an isolated working-tree snapshot. |
| Type checking | `npm run lint` passed under Node 22. |
| Jest | `npm test -- --runInBand --no-watchman` passed **36 suites and 188 tests**, an increase of 35 tests from the baseline. |
| Style | `npm run check:no-emoji` passed on retry outside the sandbox after its Git subprocess hit a sandbox restriction. New source files also passed a supplemental scan because the existing guard only enumerates tracked files. |
| Build and sitemap | The production-mode and preview builds passed all three generated-document SEO checks in each mode. The tracked, production-mode and preview sitemaps parsed as XML and contained the same four canonical URLs. Vite 8 reported a forward-compatibility advisory for its future native config loader. IndexNow verification-file generation skipped the unset key in the isolated build. |
| Routing | Vercel’s official route compiler accepted the configuration. A local HTTP fixture exercised trailing-slash normalization, both legacy redirect forms, unknown/malformed 404s, protected and share routes, robots.txt and the sitemap. |
| Browser | Playwright with installed Brave and mocked APIs verified the mobile-size JS-disabled homepage, rendered metadata, movie/TV/person deep links, poster navigation and Back, the quick-save dialog, blank and populated search, login, anonymous settings and callback behavior, watchlists, both share URL formats, missing versus retry states, and preview noindex. A synthetic OAuth session restored the exact movie return path and query and opened signed-in settings and watchlists with noindex. |

### Before and after

| Check | Pre-implementation live | Local implementation |
| --- | --- | --- |
| Homepage initial HTML | No canonical or body links. Marketing copy was hidden or confined to noscript. | Visible branded heading, description and links. One self-canonical and one initial set of metadata. |
| Homepage after React | Two titles, descriptions and robots directives, and a duplicated WebSite description. | One title, description, robots directive, self-canonical and identified site graph. |
| Valid entities | Generic homepage metadata initially and conflicting static and entity tags after rendering. | Neutral initial shell, followed by unique entity metadata and matching canonical, social URLs and JSON-LD. |
| Utility routes | Static index directives and inconsistent post-render canonicals. | Utility shell and rendered DOM both have a single noindex directive and no canonical. |
| Unknown paths | HTTP 200 followed by client navigation to the homepage. | Locally routed HTTP 404 and a stable custom 404 view. Hosted edge behavior needs preview verification. |
| Unresolved numeric routes | HTTP 200 with homepage metadata and an ambiguous failure view. | HTTP 200 from the neutral shell. A typed missing entity gets rendered noindex. An upstream failure keeps metadata neutral and offers a retry. |

## Deployment and review

1. In an authorized Vercel preview, verify actual edge behavior for the homepage, unknown and malformed paths, trailing-slash 308s, legacy query preservation, assets, utility routes, OAuth return paths, and both watchlist share formats. Verify preview protection, deployment environment, site verification policy and security headers. Existing robots disallows for nested settings and auth remain intentional. Those blocked URLs cannot expose their document noindex to crawlers.
2. Verify the canonical production deployment only after authorization. Check all four sitemap URLs for meaningful public content. Repeat the external rich-results and schema tools against the deployed homepage. Run hosted OAuth and synced watchlist checks with an approved test account. Local tests use fixtures and do not confirm the hosted provider or edge behavior.
3. Inspect `https://moviemonk-ai.vercel.app/` in Search Console. Capture **Page indexing**, its exact reason, the crawl date and both declared and selected canonicals. Compare the live tested screenshot and HTML and track branded impressions. Request indexing only after rollout verification and separate authorization. [Google URL Inspection guide](https://support.google.com/webmasters/answer/9012289)
4. Retain the previous deployment ID. If a rollout breaks homepage rendering, deep links, authentication or directives, restore the previous known-good authorized Vercel deployment or review a targeted frontend revert, then repeat the public route checks.

Backend status mapping and additional Vercel infrastructure remain separate decisions. No code was committed, pushed, merged or deployed, and no indexing requests were submitted.
