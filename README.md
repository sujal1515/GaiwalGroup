# Gaiwal Group website

Website, admin panel and backend for gaiwalgroup.com, built with Astro 7, Three.js, GSAP and Lenis, with Postgres and Resend behind it. It now carries the client's confirmed content (Content for Confirmation) and their feedback of Dec 2026; a few items are still pending (see below).

## Run it

```powershell
npm install
npm run dev      # http://localhost:4321
npm run build    # updates the database and the media files, then builds to dist/
npm run preview  # serves the build on http://localhost:4321
npm run check    # types
```

Node 22.23.4 or newer. Without a database the site still runs: it shows the original site in `seed/`, the forms say they could not send, and `/admin` is off. For the backend, copy `.env.example` to `.env` and fill it in.

## The CMS

Every text, picture and film on the site comes from the CMS at `/admin`, which keeps it in the database. The code holds no content of its own, except the animated elephant logo, the 3D textures (`public/tex/`) and a few interface labels ("Skip to content", form error messages).

- `seed/` is the original site: its text (`seed/content/`) and its 81 pictures, films and icons (`seed/media/`). `scripts/seed.mjs` brings it in before each production build. Each thing comes in once: edits are never overwritten, and a picture deleted in the CMS stays deleted. **Changing a file in `seed/` later does not change the site: edit it in the CMS.** A field added to `src/cms/schema.ts` needs its first value in `seed/content/`.
- `scripts/media.mjs` writes the library to `public/media` at each build, so files are served from Vercel's edge. What is uploaded after a build is served from the database by `src/pages/media/[file].ts` at the same addresses, until the next build.
- If the database cannot be reached, visitors get the pages kept at the edge, then the last copy in memory, then a short "back soon" page (503).

What the panel does: drafts that save by themselves, a live preview beside the form at computer, tablet and phone widths, a list of changes before publishing, scheduling, history with compare and restore, a review step for writers, publish all, page building from blocks (Extra pages), redirects, search and share previews, a media library (folders, descriptions, focus point, replace everywhere, where each file is used), search across everything (Ctrl K), and backup and restore of the text. Roles: admin, editor, writer (drafts only), enquiries.

Its look follows the OneTap Labs design.md, as variables at the top of `src/admin/admin.css`, light and dark. That file names Aftika, a licensed font; Geist stands in for it.

## Backend

Pages are rendered on request by one Vercel function and kept at Vercel's edge; publishing in `/admin` clears that copy, so edits show at once. Everything is stored in one Postgres database, media and CVs included.

| What | File |
|---|---|
| What the CMS holds: every page, its fields and their rules | `src/cms/schema.ts` |
| Loading content, publishing, schedules, changes in words, page cache, 503 page, redirects | `src/server/content.ts`, `src/middleware.ts` |
| The media library: checks, sizes, films in parts | `src/server/media.ts`, `src/pages/api/admin/media.ts` |
| Formatted text, always turned into a fixed set of tags | `src/cms/rich.ts` |
| The panel: editor, preview, library | `src/admin/`, `src/pages/admin/`, `src/components/admin/` |
| Forms: checks, CV upload, saving, routing, retention | `src/server/enquiries.ts`, `src/pages/api/enquiry.ts`, `src/pages/api/cv` |
| Emails through Resend, retries, delivery reports | `src/server/mail.ts`, `src/pages/api/resend.ts` |
| Sign-in: password, authenticator app, roles, sessions | `src/server/auth.ts`, `src/pages/admin/verify.astro` |
| Analytics without cookies; GA4 only after "Accept all" | `src/server/analytics.ts`, `src/scripts/analytics.ts` |
| Daily job: retry failed emails, delete old data, publish what is due, Monday summary | `src/pages/api/cron.ts`, `vercel.json` |
| Database tables. Add a new numbered file; never edit one that has run | `db/migrations/` |

### Going live on Vercel

1. **Database**: a new Supabase project of its own, region Mumbai (next to the function, `bom1` in `vercel.json`). Copy Connect > Transaction pooler (port 6543) into `DATABASE_URL`. The site uses only the database, so no Supabase API keys are needed, and the Data API can be turned off. Tables are closed to it either way (`scripts/migrate.mjs`). The privacy policy promises daily backups, which need the Pro plan.
2. **Environment variables**: `DATABASE_URL`, `APP_SECRET`, `SETUP_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_FROM`, `NOTIFY_EMAIL` (see `.env.example`). Until `gaiwalgroup.com` is live, set `PUBLIC_URL` to the address in use.
3. **Resend**: verify the sending domain, then add a webhook to `https://<site>/api/resend` for delivered, bounced, complained, delayed and failed, and put its signing secret in `RESEND_WEBHOOK_SECRET`.
4. **Deploy**. Production builds create the tables and bring the original site in (about 54 MB, within Supabase's free 500 MB). Preview builds leave the database alone; give previews their own database, and `MIGRATE_PREVIEW=1`, if they need one.
5. Open `/admin/setup`, create the first admin with `SETUP_KEY`, then remove that variable. Send yourself a test email from Settings.

Keep `APP_SECRET`: with a new one, everyone has to set up their authenticator app again (clear `totp_on` and `totp_secret` in `users`).

### Tests

They run the build against a real, empty Postgres and a stand-in for Resend. They also bring a database from the first version of the CMS, with edits in it, up to date:

```
npm run build
TEST_DATABASE_URL=postgres://localhost/gaiwal_test npm test
```

## Where things live

| What | File |
|---|---|
| All text and pictures | the CMS at `/admin`; the original is in `seed/` |
| A picture from the library, in its sizes and with its focus point | `src/components/Img.astro`, `src/cms/media.ts` |
| Projects (client rule: image + location only, labelled “Artist’s impression”); one that is held back stays in the CMS but is not shown | `src/components/ProjectTile.astro`, `src/components/Impression.astro` |
| Design tokens, type, buttons, motion | `src/styles/global.css` |
| Home hero: a looping 60 fps video of Mumbai’s bay — a bright morning over the sea link (the great pair of towers and two small pairs toward south Bombay, as on the real bridge; the sky brightens but the sun is never shown, as the bridge faces west), then the camera swings round to south Bombay, where two towers in the logo’s blues go up floor by floor (`rising.ts`, under a computed sky of real cloud volumes, `clearsky.ts`), and on to the Worli skyline. One pass takes 13 s (`PACE` in `journey.ts` sets how fast the keys play), then it loops. The camera and light are keyed in `src/scripts/bay/journey.ts`; its second half keeps the shots the client approved. No boats or traffic, no names on the shots (client, Dec 2026). | `src/components/Hero.astro`; the film (wide and tall) and its opening stills are in the CMS under Brand and films. They were rendered from our own 3D scene in `src/scripts/bay/*` by `scripts/render-hero-film.mjs`; after rendering again, replace them in the media library. The old drawn/built skyline is in `archive/hero-skyline-3d/` |
| Home scroll story: scroll-scrubbed aerial video, 5 chapters in the group’s voice (“we”), no company names | `src/components/Story.astro`; the film is in the CMS under Brand and films |
| Official logo, animated: the official artwork itself bends (`src/scripts/elephant.ts`): an 11-second keyed performance: the head dips, rises, and the trunk opens out of the G and waves, then a low nod and a sway; the tusk follows a beat behind, the eye blinks; on hover it rouses at once and a sheen crosses the mark | `src/components/GaiwalMark.astro` (the symbol), `src/components/Logo.astro` (header), `src/data/logo.ts` (paths from the client PDF) |
| Loader: the G springs up, the elephant rises out of it and raises its trunk as a real one does: swings it up, curls it over the head, stretches and sways (`src/scripts/trumpet.ts`, keyed from the client's reference film). The G is always the official one at its full weight (client, Dec 2026), so the trunk moves within it, and the elephant eases into its official pose as the symbol flies into the header; real loading progress draws a circle around it, springing ahead on each beat, while short phrases pop in word by word between two lines. The 3D seal that used to stamp the G is in `archive/loader-stamp` (client, Dec 2026: no stamp) | `src/components/Preloader.astro` |
| Small label over a heading (only the words, `Ramp.astro`: thin at the first letter, bold at the last) and the arrow button (plain words, green disc that moves on hover): `.eyebrow` and `.link-arrow` | `src/styles/global.css` |
| Logo colour: gradient A2, dark navy at the top to a lighter blue at the bottom (light version over dark pictures); the three colours are `logoInk` in `src/data/logo.ts` | `src/components/LogoInk.astro`, `src/components/Header.astro` |
| Navbar (logo, Contact us, menu key) and full-screen menu; logo | `src/components/Header.astro`, `src/components/Logo.astro` |
| Amenities 3D gallery after the hero (deep wine room, no background text) | `src/components/Amenities.astro`, `src/scripts/amenities/gallery.ts` |
| Selected projects: the image sits on a slab of frosted ice (its own blurred copy, a drafting grid, a hard navy edge) with a counter | `src/pages/index.astro` |
| Loader: a dot grid that gathers to the pointer, tap ripples, tilt toward the cursor; the phrases are in the CMS under Brand and films | `src/components/Preloader.astro` |
| Leadership map (dotted world, UK → Mumbai route, Mumbai/Navi Mumbai/Pune lens; the client preferred it to the satellite one, which is in `archive/map-satellite`) | `src/components/WorldMap.astro` |
| The six-companies section, taken off the home page (client feedback: focus on the group) | `archive/ventures-index/`; to bring it back, move the component to `src/components/` and place `<VenturesIndex />` before Selected projects in `src/pages/index.astro` |
| Archived sections (not built): Our promises particle buildings, demo project detail pages | `archive/promises-particles/`, `archive/projects-demo/` |
| Text that colours in word by word as you scroll (home "Our legacy", About "Our story"): add `data-scrub` to the element. The earlier version that came forward out of the distance is in `archive/text-forward` | `src/scripts/main.ts`, `.sw` in `src/styles/global.css` |
| Footer: centred, with a CSS 3D hall of receding frames behind the headline that leans with the pointer | `src/components/Footer.astro` |
| Real-world textures and sky (CC0) | `public/tex/` |
| Site-wide behaviour (smooth scroll, reveals, menus, stepper, forms, cookies) | `src/scripts/main.ts` |

## Pages

`/`, `/about`, `/about/leadership`, `/about/people`, `/ventures/{gaj-infra, somtil, sucheta-commercial, vaishnavi-enterprises, nripesh-ventures, gaiwal-associates}`, `/projects`, `/partner`, `/careers`, `/contact`, `/privacy`, `/terms`, `/cookies`, `/404`, extra pages made in the CMS (`src/pages/[slug].astro`), plus `sitemap-index.xml` and `robots.txt` (crawling allowed).

## Still pending from the client

- Office address and map, and the main enquiry email (Company details). Phone/WhatsApp is the client's: +91 93214 67834.
- Location for the project that is held back (project 03); higher-resolution originals of the project images.
- Confirmation of the leadership titles; group LinkedIn/Instagram links.
- Amenity photos are still demos; the seven names are the client's.
- A photo that fails to load is asked for again automatically (`src/layouts/Base.astro`), and photos further down are fetched as soon as the page has opened (`src/scripts/main.ts`).
- The home-page photo gallery strip and the venture-page photos are still demos.
- **Font**: Inter Tight (variable, self-hosted) throughout, after the client's Dec 2026 reference; replaces Poppins and the brief's Cormorant Garamond + Manrope, so the client should approve it. Weight carries the hierarchy: headings ~680 with tight tracking, accent words thin (250) in green, body 400. Headings below the first screen rise word by word; the home "legacy" statement is told in parts (`Statement.astro`). The preloaded variable font has a metric-matched Arial fallback, so nothing shifts when it arrives.

## Credits

- Facade, paving, stone, rock, grass, shore and boulder textures and the sky (`public/tex/`) are from [Poly Haven](https://polyhaven.com), CC0 (public domain, no attribution required), resized and converted to WebP.
- `public/tex/water_nor.webp` is the water normal map from the three.js examples (MIT licence).
- The bay scene is modelled after public stock footage of the Bandra–Worli Sea Link (Pexels); no footage is used on the site.
- The ten buildings, the city and the water ripples are generated in code; no third-party models.

## Motion and performance notes

- The home hero plays by itself: one 13 s pass whose last second melts into the opening frame, so the loop has no cut; scrolling does not affect it.
- The hero is a video, not live 3D: `src/scripts/bay` is not shipped to visitors, only used to render the film. It loads after the page has loaded, the loader waits for it for at most 1.5 s more, and it pauses off screen. Until it plays, and with reduced motion or Save-Data, a still of its first frame shows.
- On weaker GPUs ("medium" tier) the story lowers its resolution, draws a smaller water reflection and less grass, and redraws sun shadows at most a few times a second. On this machine's Intel UHD it runs at about 20 fps.
- The loader plays on every refresh and on arrival from outside the site, on every device; clicking between pages skips it. Never with reduced motion. It stays until the elephant is in place (about 3 s) and at most 9 s; a failsafe releases the page at 11.5 s. Its state lives on the loader element, not on `<html>`: switching classes on `<html>` restyled the whole page and cost ~300 ms of blocking time on phones.
- Moving between pages: Chrome and Edge prepare a page while the pointer rests on its link (speculation rules in `Base.astro`; menu pages only in `Admin.astro`), Safari and Firefox fetch it on hover or touch (`main.ts`). A prepared page counts as a visit, and loads its film and lower photos, only once it is opened (`src/lib/seen.ts`). Single enquiries are never prepared, because opening one marks it as read. The wipe between pages takes 0.26 s (`global.css`).
- The header shows the symbol only (no wordmark). The elephant is animated in `GaiwalMark.astro` with one shared loop: the head and trunk moving as one gesture (keyed in `elephant.ts`), the tusk a beat behind, irregular blinks, pointer-follow and hover.
- On phones, sections below the first screen use `content-visibility: auto`, so their layout is skipped until they come near the screen.
- Intro text uses CSS animations from first paint, so the headline does not wait on JavaScript.
- Lighthouse (local production build, 20 Dec 2026, brief palette and fonts): mobile Performance home 95, About 99, Projects 98, Contact 98; desktop 100 on all four. Accessibility, Best Practices and SEO 100. Re-run on the real host with real images before launch. GSAP and Lenis load only on screens 900px and wider (`src/scripts/motion.ts`).
- Smoothness: on integrated graphics the 3D story drops bloom and uses single-pass FXAA instead of SMAA, and lowers its resolution until frames take under ~21 ms (about 45 fps on the Intel UHD test laptop, up from ~30). Strong GPUs keep the full pipeline.
- Responsive check: every page at 320, 375, 414, 768, 1024, 1280 and 1920px with no sideways overflow or cut-off text.
