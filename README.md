# Kannan portfolio: 2026 main site

> **This branch is a saved version.** It is the site that was live at https://kannabuilds.vercel.app/
> until 25 December 2026, when the redesign replaced it: the 3D "K" hero with the horizon background,
> the project reel and the first booking page. It is kept as it was and is not developed further.

The portfolio of Balachander Kannan, live at https://kannabuilds.vercel.app/. It is a static Astro site with a WebGL hero, scroll-driven scenes and page transitions. The K model, the shaders and the project films are original to this project.

## Run locally

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3004/. Astro manages the development server in the background; use `npx astro dev status`, `npx astro dev logs` or `npx astro dev stop` to manage it.

```sh
npm run build     # Type-check and create the static site in dist/
npm start         # Preview the production build on port 3004
npm run films     # Re-record the scroll-through films of the live project sites
npm run film -- <video> <slug> --start 0 --end 12   # Turn any recording or generated clip into a looping project film
npm run assets    # Recreate the original GLB model and illustrated covers
npm run test:e2e  # Browser checks using installed Google Chrome
```

Stop the development server before starting the production preview on the same port. If the browser reports `504 Outdated Optimize Dep` after installing a package or running a build, restart the development server.

For production browser verification, preview on another port and set `PLAYWRIGHT_BASE_URL` to that URL before running `npm run test:e2e`.

## The experience, scene by scene

1. **Preloader.** A counter fills the outlined wordmark, then asks whether to enter with sound. Five shutters lift to reveal the hero. It shows once per browser session.
2. **Hero.** The chrome K floats over a contour-line field that bends around the pointer. The KANNAN wordmark is a variable font: letters near the pointer grow heavier and wider. Scrolling stretches the word apart while the works sheet rises over the stage.
3. **Works reel.** Project screens ride a drum that turns with the scroll, lean with scroll speed and snap to the nearest project when the scroll stops. The screen in front plays a film of the live site.
4. **About, approach.** A duotone portrait that returns to colour on hover, text that brightens as it is read, figures counted from the data.
5. **Experience.** A paper sheet that slides over the approach scene, pins and travels sideways; each card swings as it crosses and its number drifts behind (a vertical list on narrow screens).
6. **Credentials.** Two holographic cards that tilt towards the pointer, then the list of verified courses.
7. **Capabilities, contact.** Rows that invert and stretch on hover; the K returns beside the contact headline.
8. **Footer.** The page lifts away to reveal it.

Everything has a reduced-motion path: nothing is pinned, every project is listed, and no film plays.

## Editing

- `src/data/portfolio.ts`: profile, projects, experience, credentials and capabilities. Every figure on the page is counted from this file.
  - A project's `film` and `poster` point at its clip and first frame in `public/videos/`. Both are optional.
- `src/data/alias.ts`: the Autodesk Alias garage catalogue. `/alias/` is private: it is built only by `npm run dev` or when `PUBLIC_ALIAS_GARAGE=true`, and shows labelled placeholder cars until real models are added.
- `src/data/portfolio-under-review.ts`: four preserved projects, not imported by the public website.
- `src/pages/`: home, works index, generated project pages, the booking page (`book/`), the 404 page and the private garage.
- `src/data/booking.ts`: booking hours, notice, blocked dates and call topics (see Bookings below).
- `api/book.ts`: the one server function, which emails a call request to the owner.
- `src/layouts/Studio.astro`: header, full-screen menu, preloader, page curtain, footer and metadata.
- `src/styles/`:
  - `tokens.css`: colours, typefaces, spacing and shared primitives.
  - `chrome.css`: header, menu, footer, cursor, preloader and page curtain.
  - `home.css`: every home scene.
  - `work.css`: project screens, the works index, case studies and the 404 page.
  - `garage.css`: the private garage.
  - `booking.css`: the booking page, the contact strip of open days, the mobile "Book a call" bar and every call to action.
- `src/scripts/`:
  - `site.ts`: start-up, smooth scrolling, page transitions, the menu and the footer reveal.
  - `home.ts`: the hero wordmark, the works reel, the sideways experience track and the credential cards.
  - `world.ts` with `src/shaders/field.frag.glsl`: the WebGL backdrop and the K. Quality steps down by itself on slow graphics.
  - `stage.ts`: the numbers the scroll timeline and the WebGL scene share.
  - `motion.ts`: preloader, cursor, magnetic buttons, split-text reveals and the marquee.
  - `detail.ts`: effects shared by every page (text fill, counters, image wipes, films, tilts, the live clock).
  - `sound.ts`: the synthesised ambience and interface cues. Nothing plays until the visitor asks.
  - `booking.ts` with `booking-rules.ts`: the booking page, the contact strip and the mobile bar. The rules file is shared with `api/book.ts`.
  - `garage/`: the garage engine.
- `scripts/capture-project-films.mjs`: records the project films. Add or change a site in the `films` list at the top.
- `scripts/encode-film.mjs` (`npm run film`): turns a screen recording or a generated clip (MP4, MOV, WebM) into a site film. Chrome decodes it and the tail dissolves into the first frame so the loop has no jump. Contrail's film is cut from the owner's own recording this way.
- `docs/HIGGSFIELD_SHOTLIST.md`: two optional film slots (a living portrait and a contact ambience) with ready-to-paste prompts. A slot switches on when its file exists in `public/videos/`.
- `tests/`: journeys, project assets, mobile, reduced motion, the preloader, the garage and bookings (`booking.spec.ts`, which also tests the server function directly). Screenshots are written to `artifacts/`.
- `PROJECT_TRACKER.md` and `docs/AWWWARDS_UPGRADE_PLAN.md`: plan and progress log.

The copied Next.js source remains in `src/app/` and can be run using `npm run legacy:dev`; it is excluded from the Astro build.

## Assets

- **Typefaces:** Archivo (variable weight and width), Instrument Serif and DM Mono, all under the SIL Open Font Licence and bundled through Fontsource. The garage headings use Cormorant Garamond from `public/fonts/`.
- **Portrait:** `public/images/profile/kannan-original.jpg` is the supplied photo; the WebP files are resized copies. The duotone is CSS only; no face generation or retouching is used.
- **Project films:** real scroll-throughs of the live sites, recorded by `npm run films`. Contrail's is cut from the owner's screen recording (`npm run film`). Hokkaido has no film because its live site currently answers 404, so its case study shows "Live site currently offline" instead of a link.
- **Screenshots:** the case-study previews are browser captures from 2026-10-03.

## Bookings

`/book/` lets a visitor request a 30-minute video call. It is a request, not a booking: nothing is reserved, there is no database, and nothing is emailed to the visitor. The owner gets an email and confirms (or suggests another time) by replying; replies go straight to the visitor.

- **Availability** lives in `src/data/booking.ts`: time zone, working days, opening hours, slot length, minimum notice, how far ahead, blocked dates and the topics. The same rules draw the calendar and check each request on the server, so a change applies to both after the next deploy.
- **Links** can preselect: `/book/?topic=website` (any topic `id`) and `/book/?day=2026-11-19`.
- **Email** is sent by `api/book.ts` through [Resend](https://resend.com). Set these in Vercel → Project → Settings → Environment Variables (Production, and Preview if wanted), then redeploy:
  - `RESEND_API_KEY`: a Resend API key with sending access.
  - `BOOKING_TO_EMAIL`: the inbox that receives requests. Keep it out of the repository.
  - `BOOKING_FROM_EMAIL` (optional): a sender on a domain verified in Resend. Without it Resend's test sender `onboarding@resend.dev` is used, which can only deliver to the address that owns the Resend account.
- **Without those variables**, and in local development (where `/api/book` does not exist), sending shows a "Send it by hand" panel with the whole request ready to copy and a LinkedIn link. Nothing is lost.
- Type-check the function with `npx tsc -p api`.

## Deployment

`vercel.json` selects the Astro preset, runs `npm run build` and publishes `dist`. Vercel also deploys `api/book.ts` as a Node.js function next to the static site; its only secrets are the booking variables above. The folder is linked to the Vercel project `kannabuilds/kannabuilds`; deploy with `vercel deploy --prod`. On this machine the Vercel CLI needs Avast's certificate (see `PROJECT_TRACKER.md`).
