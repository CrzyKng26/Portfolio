# Project Tracker — Kannan Portfolio (Awwwards Upgrade)

**Repo:** `CrzyKng26/Portfolio` · **Path:** `D:\Websites\webdev portfolio\Kannan main`
**Plan:** [`docs/AWWWARDS_UPGRADE_PLAN.md`](docs/AWWWARDS_UPGRADE_PLAN.md)
**Obsidian context:** `D:\Obsidian\06_AI\03_Context\Projects\Webdev-Portfolio\KANNAN_MAIN_CONTEXT.md`

> Update this file at the end of every work session: tick tasks, add a log entry at the top of the Work Log, and update the status table.
> The Obsidian memory watcher watches this folder, so changes to this file are picked up automatically.

---

## Status

| Phase | Status | Progress |
|---|---|---|
| P0 Foundation and cleanup | ⏳ Not started | 0 / 7 |
| P1 Identity and design system | 🟡 Mostly done | 4 / 6 |
| P2 Alias asset pipeline | 🟡 Ready, waiting for models (future) | 2 / 6 |
| P3 Garage MVP | ✅ Built (private, behind `PUBLIC_ALIAS_GARAGE`) | 8 / 8 |
| P4 Garage premium | 🟡 In progress | 6 / 10 |
| P5 Site experience | ✅ Rebuilt (cinematic redesign) | 7 / 8 |
| P5b Credentials | ✅ Done | 8 certificates live |
| P6 Case studies | ⏳ Not started | 0 / 5 |
| P7 Performance, a11y, SEO | ⏳ Not started | 0 / 7 |
| P8 Launch and submit | ⏳ Not started | 0 / 5 |

**Current focus:** Live: deploy kannabuilds-d1c86gjk5 (commit 8b81395) with the horizon hero, lime characters and AI developer copy.

**Live:** https://kannabuilds.vercel.app (Vercel project `kannabuilds/kannabuilds`; this folder is linked to it, and you deploy with `vercel deploy --prod`). The original site's last deployment, `kannabuilds-6hjvfjrve`, is kept for rollback.

**Garage visibility:** `/alias/` exists only in `npm run dev`, or when the build sets `PUBLIC_ALIAS_GARAGE=true`. To launch it, add models to `src/data/alias.ts`, set the env var on Vercel, and add a nav link.

---

## Tasks

### P0 — Foundation and cleanup
- [ ] Remove legacy Next.js/React code (`src/app/`, `src/components/*.tsx`, `next.config.ts`, `next-env.d.ts`, `.next-gptastra/`) and deps (`next`, `@react-three/*`, `eslint-config-next`, `lucide-react`)
- [ ] Rewrite `AGENTS.md` / `CLAUDE.md` for the Astro stack
- [ ] Rename the package (`gptastra-portfolio` → `kannan-portfolio`)
- [ ] Reformat `site.ts`, `world.ts` and `index.astro` into readable modules; add Prettier
- [ ] Build the shared WebGL engine (`src/scripts/engine/`): one renderer, scene manager, loaders, GPU tier
- [ ] Migrate the home world (`world.ts`) onto the engine (2 contexts → 1)
- [ ] Green `npm run build` and Playwright on CI (GitHub Actions)

### P1 — Identity and design system
- [ ] Mood board (Home and Garage)
- [x] Choose the type pairing and license it: Archivo (variable weight and width), Instrument Serif, DM Mono, all SIL OFL
- [x] Colour tokens (ink, paper, iris gradient, per-project colour)
- [x] Grid, spacing and motion tokens (`src/styles/tokens.css`)
- [x] Line motif: the contour-field shader behind the hero (`src/shaders/field.frag.glsl`)
- [ ] Key frames: Garage bay row, inspect view, preloader

### P2 — Alias asset pipeline
- [ ] Receive the model list and files from Kannan
- [ ] Pilot: Alias → FBX/OBJ → Blender cleanup → GLB
- [ ] `gltf-transform` optimisation script (`scripts/optimize-models.mjs`): meshopt, KTX2, LOD1
- [x] Material naming convention defined; the loader auto-binds `paint` (see `src/data/alias.ts` header)
- [x] `src/data/alias.ts` typed schema with 4 labelled placeholder entries; GLB + Meshopt loader ready
- [ ] Remaining models processed (each ≤ 6 MB hero, ≤ 1.5 MB LOD1)

### P3 — Garage MVP
- [x] `/alias/` route (private: dev or `PUBLIC_ALIAS_GARAGE=true`, noindex while placeholders); nav entry deferred until launch
- [x] Garage environment: concrete floor, ribbed wall, tube lights, one moving RectAreaLight, room environment, bays
- [x] Turntables with constant "watch-winder" auto-rotation (~24 s per revolution)
- [x] Bay navigation: scroll, ←/→ keys, swipe, Next/Prev buttons
- [x] Spec plaque UI plus `BAY 0X / 0N` counter
- [x] Enter → inspect (camera push, fade to studio); Esc → back
- [x] Drag-orbit with damping; rotation pauses while dragging and resumes after 2.8 s
- [x] List-view fallback (no-WebGL, screen readers)

### P4 — Garage premium
- [x] Roller-shutter intro plus tube-light flicker
- [x] Zebra-stripe shader mode
- [x] Wire and Clay modes (keys 1–4)
- [x] Car-paint material (clearcoat) plus swatches
- [x] Hotspots with notes (fly-to camera still to do)
- [ ] Process strip (sketch → curves → surfaces → render)
- [x] Light sweep on bay arrival (bay lights power up as the car arrives)
- [ ] Garage sound design
- [ ] Photo mode (PNG capture)
- [ ] GPU-tier fallback: turntable image sequence

### P5 — Site experience
- [x] Preloader (counter tied to font and asset load, highlight-line sweep), once per session
- [x] Sound-consent gate plus a richer ambient sound (filtered, breathing chord)
- [x] Magnetic context cursor ("View", "Verify", "Say hi", "Enter")
- [x] Full-screen menu (clip reveal, staggered links; a WebGL reveal is still optional)
- [x] Page-transition curtain (Swup) — shared-element version still to do
- [ ] Works filters (project films are in: `film` and `poster` on each project)
- [x] About, Experience (sideways track) and Contact redesign
- [x] Extras: split-text heading reveals, velocity marquee, scroll progress, hero letter entrance, portrait parallax, wordmark light sweep

### P6 — Case studies
- [ ] Case-study template (problem → approach → craft → result)
- [ ] The Hooked Tales
- [ ] Hokkaido
- [ ] V20 — VR Cricket
- [ ] Porca & Vaca

### P7 — Performance, a11y, SEO
- [ ] Lighthouse mobile ≥ 90 on all pages
- [ ] OG images per page
- [ ] Sitemap plus JSON-LD (Person, CreativeWork)
- [ ] axe audit clean
- [ ] Reduced-motion and keyboard paths verified
- [ ] Safari / iOS WebGL testing
- [ ] Bundle and model budgets enforced

### P8 — Launch and submit
- [ ] Custom domain plus analytics
- [ ] Final QA pass
- [ ] 30 s showcase video
- [ ] Submit to Awwwards, CSSDA and FWA
- [ ] LinkedIn and Behance launch posts

---

## Open questions / blockers
- Alias models are a future endeavour; the garage stays private until they exist
- Higgsfield: still cannot generate from here (checked 2026-11-12: free plan, 0 credits, and the connector has no generate tool). Two film slots are wired and switch on when the file exists; prompts are in `docs/HIGGSFIELD_SHOTLIST.md`
- Hokkaido: the live site https://hokkaidojapres.netlify.app/ answers 404 (Netlify "Site not found"), so its "Visit live website" link is dead and it has no film. Needs the new URL, or the link removed
- Custom domain? (blocks P8)
- Vercel auto-deploy is not set up (parked by the user on 2026-11-12). To set it up, connect the repository in Vercel or add a GitHub Actions deploy that uses a `VERCEL_TOKEN` secret. Until then, deploy manually with `vercel deploy --prod`
- The trial project `kannan-portfolio` (kannan-portfolio-blush.vercel.app) is now redundant. Delete it in the Vercel dashboard if it isn't wanted

---

## Work Log
_Newest first. Format: `### [YYYY-MM-DD HH:MM] Title` → Done / Files / Decisions / Next._

### [2026-11-24 14:05] Matrix contrast colour
- **Done:** the hero's characters have their own lime colour (`ink` in `src/scripts/world.ts`), opposite the violet sky, and are about 30% bigger (17 → 22 px cells). Soft dark pools keep the hero text clear of them.
- **State:** the horizon and copy commit `c86bc27` was made, but its deploy was stopped by the owner and never reached Vercel. This change followed as `8b81395`, and both went live together as `kannabuilds-d1c86gjk5` (rollback: `kannabuilds-i1ii0thei`); live suite 30 passed, 1 skipped.

### [2026-11-24 13:45] Horizon hero, copy changes
- **Done:** hero background switched from the eclipse to the horizon view (violet sky dark at the corners, crest at the top of the wordmark, dark fade under the header). Copy that said the work is made with AI removed (intro, hero line, "How I build"). TCS role is now AI Developer (automations, AI bots and agents); Radia, VBA and End User Computing removed.
- **Verified:** build 9 pages; no removed phrase in any shipped page or script; Playwright 30 passed, 1 skipped; home scroll 101 fps, 2% jank, no long tasks.
- **Not done:** not committed or deployed.

### [2026-11-22 16:45] New backgrounds, Contrail first, performance
- **Done:**
  - **Hero background:** React Bits "Gradient ASCII", ported to plain TypeScript (`src/scripts/backgrounds/gradient-ascii.ts`). Eclipse shape centred on the K so the glyph corona frames it and the text stays on dark; violet → cyan palette. It replaces the old contour shader, so the hero now runs one Three.js renderer instead of two.
  - **"Make it felt" background:** React Bits "Grainient" (`src/scripts/backgrounds/grainient.ts`), violet → cyan with film grain; the pointer stirs it and a click swirls it. The blurred glow and orbit lines are gone. A static gradient shows without WebGL or with reduced motion.
  - **Licence:** MIT + Commons Clause, which allows use as part of a website; the notice is in `src/scripts/backgrounds/LICENSE-react-bits.md`.
  - **Contrail** is now the first project.
  - **Speed:** the main cost was forced reflows (code reading layout after writing styles, several times per frame). Fixed: the marquee no longer measures itself every frame (and pauses off screen); the K and the hero wordmark use positions measured on resize; the header and the mobile bar read a shared scroll value (`stage.scroll`, fed by Lenis) instead of `scrollY`; the reel writes card state only when it changes; the wordmark skips invisible font updates. Also removed a 90 px blur that re-rendered every frame and the shadow painted around the whole page.
  - **Glitch:** removed the reel's automatic snap, which moved the page a second time on its own after the visitor stopped scrolling.
- **Measured (production build, Intel UHD, wheel scroll through the home page):** 56 → 73 fps, janky frames 10% → 4%, long tasks 11 → 0; style recalculation 5,024 → about 3,200 per run. Mobile 112 fps, 2% jank.
- **Verified:** astro check 0 errors; `tsc -p api` clean; build 9 pages, no draft leak; Playwright 30 passed, 1 skipped (private garage).
- **Deployed:** commit `4f1b2f0`, deployment `kannabuilds-i1ii0thei` (rollback: `kannabuilds-3ielpdhfk`); live suite 30 passed, 1 skipped.

### [2026-11-17 21:40] Deployed: redesign, bookings, Contrail
- **Commit:** `8ac8de4` on `feature/cinematic-redesign` (local; not pushed, not merged to main).
- **Deploy:** `kannabuilds-3ielpdhfk` is live on https://kannabuilds.vercel.app. Rollback target: `kannabuilds-h8kag63ry` (`vercel rollback kannabuilds-h8kag63ry-kannabuilds.vercel.app --scope kannabuilds`).
- **Verified live:** all pages 200; `/api/book` deployed (validates input, GET 405); security and cache headers present; `/alias/` 404; Playwright 30 passed, 1 skipped against the live site.
- **Drafts:** `drafts/` and `src/data/portfolio-drafts.ts` are git-ignored because the GitHub repo is public; they exist only on this machine.
- **Still to do:** Resend variables for booking email (until then the copy-and-send fallback shows); push the branch / open a PR; legacy Next.js cleanup; Higgsfield clips.

### [2026-11-17 03:15] Bookings, two new projects, motion pass
- **Done:**
  - **Bookings:** new `/book/` page with a month calendar, time slots in the visitor's zone (IST toggle), details form and two outcomes (sent, or "send it by hand" with a copyable summary). Requests are emailed to the owner by `api/book.ts` through Resend; nothing is booked automatically and nothing is emailed to the visitor. Availability rules in `src/data/booking.ts`, shared with the server.
  - **CTAs:** "Book a call" in the header, menu, hero, after the reel, About, every capability row (with topic), the AI statement, the contact scene (with a strip of the next open days), case studies, works index, 404, footer, and a mobile bar that hides over the reel and contact.
  - **Projects:** Contrail (05) with a film cut from the owner's own screen recording. Hokkaido shows "Live site currently offline" instead of a dead link.
  - **Motion (applying the vault's GSAP skills):** reel snaps to the nearest project and leans with scroll speed; experience cards swing and their numbers drift (containerAnimation); scenes tuck back under the next sheet; works-index screens grow into place with drifting films; case-study covers pull back on scroll; big headlines skew with scroll speed.
  - **Production:** sitemap.xml, robots.txt, security and cache headers in vercel.json.
  - **Tooling:** `npm run film -- <video> <slug>` turns any recording or Higgsfield clip into a looping site film.
- **Verified:** astro check 0 errors; `npx tsc -p api` clean; build 10 pages, no `/alias/`; Playwright 30 passed and 1 skipped (private garage) on the production build.
- **Owner action to switch on email:** Resend account, then Vercel env vars `RESEND_API_KEY`, `BOOKING_TO_EMAIL` (and optionally `BOOKING_FROM_EMAIL` on a verified domain), redeploy. Until then the page shows the copy-and-send fallback.
- **Not done:** not committed or deployed. Legacy Next.js code still in `src/app/`. Higgsfield clips still pending. Not tested on Safari or a real phone.

### [2026-11-13 00:30] Cinematic redesign
- **Why:** The previous pass added polish to the old layout, and the user said it still looked like the old site. This pass rebuilds the experience itself while keeping the real content.
- **Done:**
  - **New visual system:** Archivo variable (weight and width), Instrument Serif italics, DM Mono; ink, paper and an iris gradient; four new stylesheets replace the six old ones.
  - **Hero:** the chrome K over a contour-line field that bends around the pointer; a full-width variable-font wordmark that reacts to the pointer and stretches apart on scroll.
  - **Works reel:** project screens on a drum that turns with the scroll; the screen in front plays a film of the live site.
  - **Films:** real scroll-throughs of The Hooked Tales, V20 and Porca & Vaca, recorded by `npm run films` (about 1.6 MB each).
  - **Scenes:** duotone portrait, text that fills as it is read, counted figures, a paper Experience sheet that travels sideways, holographic credential cards, inverting capability rows, the K returning at Contact, a footer revealed from under the page.
  - **Chrome:** new preloader with five shutters, five-shutter page curtain, full-screen menu, header that blends over dark and paper, interface sound cues, a 404 page.
  - **Project pages:** editorial works index, case-study page with film cover, facts strip and next-project panel.
- **Performance:** the first backdrop shader cost about 15 ms a frame on Intel UHD graphics (43 fps). It now reads a precomputed noise texture (about 100 fps uncapped) and steps its resolution down by itself on slow devices.
- **Removed:** the "Original portfolio" and "Original case study" links, which pointed at this same site since it replaced the original on kannabuilds.vercel.app.
- **Files:** new `src/styles/{tokens,chrome,home,work}.css`, `src/scripts/{home,stage,sound}.ts`, `src/shaders/field.frag.glsl`, `src/pages/404.astro`, `scripts/capture-project-films.mjs`, `public/videos/`, `docs/HIGGSFIELD_SHOTLIST.md`; rewritten `site.ts`, `world.ts`, `motion.ts`, `detail.ts`, `Studio.astro`, `index.astro`, `works.astro`, `work/[slug].astro`, `ProjectArt.astro`, both test files and the README.
- **Verified:** astro check 0 errors; Playwright 10/10 on the dev server and 9/9 on the production build (the garage test is skipped there, as the garage is not built); 7 pages, no `/alias/`; no sideways overflow at 390 px; reduced motion unpins everything.
- **Not done:** not committed, not deployed. Higgsfield films not generated (see blockers). Not tested on Safari or a real phone.
- **Next:** review, commit and deploy; generate the two Higgsfield films; fix the Hokkaido link.

### [2026-11-12 19:40] Upgrade live on kannabuilds.vercel.app
- **Done:** Linked this folder to the existing `kannabuilds` project and deployed to production (`kannabuilds-a2z0v9ct4`). The upgrade now replaces the original site on the same domain.
- **Verified:** `/` and `/works/` return 200, and `/alias/` returns 404. The page has the preloader, credentials, contact ring and clock.
- **Rollback:** the original's deployment `kannabuilds-6hjvfjrve` is still in the project. Run `vercel rollback kannabuilds-6hjvfjrve-kannabuilds.vercel.app --scope kannabuilds`, or use Instant Rollback in the dashboard.
- **Decisions:** The user chose to deploy into the same project rather than move the domain.

### [2026-11-12 19:10] Deployed to Vercel
- **Done:**
  - Installed Vercel CLI 65.14.0 and logged in. Avast HTTPS scanning requires `NODE_EXTRA_CA_CERTS=C:\ProgramData\Avast Software\Avast\wscert.pem` and `NODE_USE_SYSTEM_CA=1`.
  - Created a separate project, `kannan-portfolio`, in the kannabuilds team, linked this folder to it, and deployed to production.
- **Live:** https://kannan-portfolio-blush.vercel.app
  - `/` and `/works/` return 200, and `/alias/` returns 404.
  - The page has the preloader, credentials, contact ring and clock, with no console errors.
- **Decisions:** Kept the new site in its own project, so the original at kannabuilds.vercel.app is untouched until the user decides.
- **Next:**
  - Give the Vercel GitHub app access to the repo, then run `vercel git connect` to turn on auto-deploys.
  - Decide whether to move kannabuilds.vercel.app to the new site.

### [2026-11-12 17:35] Detailing pass on the existing design
- **Done:** Kept the original layout and content and added a detailing layer:
  - Film grain; the header tucks away on scroll down and returns on scroll up or when the mouse reaches the top.
  - Rolling nav labels, drawn text-link underlines, and a numbered, staggered mobile menu.
  - Section labels that scramble into place, and image wipes on the portrait, project covers and previews.
  - The Experience timeline line draws on scroll and highlights each chapter; the "Make it felt" orbits counter-rotate.
  - Capability hover sweeps, a rotating text ring on the "Let's talk" button, a footer wordmark that rises letter by letter, and a live Chennai clock.
  - Tilting work cards with staggered entry, a parallax screenshot on project pages, a "Next project" hover, and body copy revealed by line.
- **Fixes:** Split text now re-splits on resize (`autoSplit`), so there's no stale desktop wrap on mobile. Experience and About are clipped horizontally so the motion can't widen the page.
- **Files:** new `src/scripts/detail.ts` and `src/styles/detail.css`; edited `motion.ts`, `site.ts`, `Studio.astro`, `index.astro`, `works.astro`, `work/[slug].astro`, `tests/portfolio.spec.ts`.
- **Verified:** astro check reports 0 errors; Playwright 10/10; the production build has 6 pages; screenshots were reviewed for experience, contact, footer, works and the mobile menu.

### [2026-11-12 15:15] Motion layer, credentials section, private Alias Garage
- **Done:**
  - Preloader with a sound gate (once per session).
  - Magnetic cursor, page-transition curtain, split-text reveals, velocity marquee, scroll progress, hero entrance and parallax, richer ambient sound.
  - Credentials section with 8 certificates: Claude Certified Developer (Credly link), Azure AI Fundamentals, and 6 Udemy courses with `ude.my` verify links.
  - Alias Garage at `/alias/`: bays, watch-winder turntables, wheel/key/swipe navigation, inspect with orbit, Zebra/Wire/Clay modes, paints, hotspots, shutter intro, list view and adaptive resolution. It uses 4 labelled placeholder cars.
  - Project-card video slot for future Higgsfield clips.
- **Files:**
  - New: `src/scripts/motion.ts`, `src/scripts/garage/{garage,concept,materials}.ts`, `src/data/alias.ts`, `src/pages/alias/[...model].astro`, `src/styles/{motion,credentials,garage}.css`, `tests/upgrade.spec.ts`, `.claude/launch.json` (dev on port 3006).
  - Edited: `index.astro`, `Studio.astro`, `site.ts`, `portfolio.ts`, `ProjectArt.astro`, `env.d.ts`, `tests/portfolio.spec.ts`.
- **Verified:** `astro check` reports 0 errors. Playwright: 10/10 pass on the dev server. The production build has 6 pages and no `/alias/`. A build with `PUBLIC_ALIAS_GARAGE=true` includes `/alias/` (noindex). There is no horizontal overflow at 390 px.
- **Decisions:** The garage is hidden by build flag, not just unlinked. A single moving area light keeps the garage cheap on integrated GPUs. The shutter uses a CSS transition (wall-clock) so it never stalls. The preloader is a labelled dialog (accessible).
- **Not done / next:** P0 cleanup, full-screen menu, shared-element transitions, works filters, case studies, real Alias models, Higgsfield clips. Committed as `ab67961` on branch `feature/motion-credentials-garage` (not pushed, not merged).

### [2026-11-12 13:35] Obsidian project note refreshed
- **Done:** With Kannan's approval, replaced the stale "Next.js / Unknown" content in `D:\Obsidian\01_Projects\webdev-portfolio--Kannan-main-.md` with verified facts and the current plan status.
- **Next:** Recheck in the next session that the vault's discovery engine has not regenerated the note.

### [2026-11-12 13:25] Site audit + Awwwards upgrade plan + Alias Garage spec
- **Done:** Audited the codebase (Astro 7, Three.js, GSAP, Lenis, Swup; legacy Next.js code still present). Reviewed the alche.studio reference. Wrote the full upgrade plan, including the Alias Garage experience spec, asset pipeline, architecture and phases. Created this tracker. Connected the project to the Obsidian vault context.
- **Files:** `docs/AWWWARDS_UPGRADE_PLAN.md` (new), `PROJECT_TRACKER.md` (new). Obsidian: `06_AI/03_Context/Projects/Webdev-Portfolio/KANNAN_MAIN_CONTEXT.md` (new), ledger and Claude work log appended.
- **Decisions:** Stay on Astro and Three.js (no framework switch). One shared WebGL renderer before building the Garage. Zebra-stripe analysis as the signature Alias feature. Highlight-line motif as the site-wide identity.
- **Next:** Kannan supplies the Alias models and inputs. Start P0 cleanup.

### [2026-11-13] Cinematic redesign published
- Deployed the current feature/cinematic-redesign working tree into the existing kannabuilds Vercel project, following the owner's request to publish.
- Production: https://kannabuilds.vercel.app; deployment kannabuilds-h8kag63ry (dpl_DGGwAZM4ZWSeLJpTpHiV8J53QYWP), READY.
- Build/type check passed; live HTTP 200 with new hero-tagline, variable wordmark and experience-track markup. Live browser suite verification follows.
- Previous production kannabuilds-a2z0v9ct4 remains available for rollback. No domain move. Higgsfield generation is still pending.

- **Final live validation (13 November 2026):** All nine applicable browser journeys passed against https://kannabuilds.vercel.app; private garage test correctly skipped. The initial run had two local antivirus certificate failures; reruns using the installed trusted CA passed asset routes/films and correctly skipped garage. Home/works HTTP 200, alias HTTP 404. No browser failures remain in the applicable tested journeys.
