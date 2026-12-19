# Gaiwal Group website — front-end build

Static site for gaiwalgroup.com, built with Astro 6, Three.js, GSAP and Lenis. It uses demo images and placeholder content until the client's material arrives.

## Run it

```powershell
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to dist/
npm run preview  # serves dist/ on http://localhost:4321
```

Node 22.12 or newer. Astro is pinned to v6 (v7 needs Node 22.23+), and Vite to v7 through `overrides`.

## Where things live

| What | File |
|---|---|
| Headline, phone, WhatsApp, address, stats | `src/data/site.ts` |
| The six companies (names, legal names, colours, services, process, emails) | `src/data/ventures.ts` |
| Projects | `src/data/projects.ts` |
| Leadership, team, partner types, values | `src/data/people.ts` |
| Open roles | `src/data/roles.ts` |
| Demo image IDs (Unsplash) | `src/data/images.ts` |
| Design tokens, type, buttons, motion | `src/styles/global.css` |
| Home hero: nonstop skyline, drawn on the right and built on the left | `src/components/Hero.astro`, `src/scripts/hero/skyline.ts` (scene, camera, seafront, traffic, drawing annotations), `src/scripts/hero/buildings.ts` (the ten building designs) |
| Home scroll story (5 chapters, morning to evening: the Bandra–Worli Sea Link, ending on the Worli skyline) | `src/components/Story.astro`, `src/scripts/story/*` |
| First-visit intro (plan. build. belong.) | `src/components/Preloader.astro` |
| Navbar (logo, Contact us, menu key) and full-screen menu; logo | `src/components/Header.astro`, `src/components/Logo.astro` |
| Amenities 3D gallery after the hero (deep wine room, no background text) | `src/components/Amenities.astro`, `src/scripts/amenities/gallery.ts`, `src/data/amenities.ts` (demo photos) |
| Our promises (also the #ventures anchor): pinned scroll scene. A full-width particle building under a statement shrinks into a card; scrolling then rebuilds it as each company's building (tower, civic hall, frame with crane, twisting tower, raked glass tower, Vastu courtyard house) with its name, tag and promise on a caption line | `src/components/Promises.astro`, `src/scripts/promises/buildings.ts` (the line drawings), `src/scripts/promises/particles.ts` |
| Footer: centred, with a CSS 3D hall of receding frames behind it that leans with the pointer | `src/components/Footer.astro` |
| Real-world textures and sky (CC0) | `public/tex/` |
| Site-wide behaviour (smooth scroll, reveals, menus, stepper, forms, cookies) | `src/scripts/main.ts` |

Every field in `src/data/*` is meant to become an editable field in the admin panel.

## Pages (24 built)

`/`, `/about`, `/about/leadership`, `/about/people`, `/ventures/{gaj-infra, somtil, sucheta-commercial, vaishnavi-enterprises, nripesh-ventures, gaiwal-associates}`, `/projects`, `/projects/[6 demo projects]`, `/partner`, `/careers`, `/contact`, `/privacy`, `/terms`, `/cookies`, `/404`, plus `sitemap-index.xml` and `robots.txt` (crawling allowed).

## Still placeholder (must change before launch)

- Phone / WhatsApp number, office address and map (`site.ts`, marked `PLACEHOLDER`)
- Logo: a temporary wordmark, GAIWAL in a heavy grotesk with a green dot tucked into the L, in `src/components/Logo.astro` (outlined paths, no font needed) and `public/favicon.svg` (the brief says the real logo is due 16 Dec)
- Amenities: names and photos are demos (`src/data/amenities.ts`)
- **Fonts (brief)**: Cormorant Garamond for headings (italic for accent words) and Manrope for text, both self-hosted through Fontsource.
- **Palette (brief)**: Navy #1B2346, Group Green #A6D46A, Deep Green #3E6B1F (readable accent on light; still named `--maroon` in the CSS), GAJ Blue #2F5FD0, Midnight #0E1C4A, Ivory #FAFAF7, Slate #55607A. One accent per company in `src/data/ventures.ts` (GAJ Infra uses GAJ Blue, Somtil Deep Green).
- **Design essentials also applied**: 1312px max width, 12 columns, 64px margins (20px under 900px); card hover lift; full-width buttons and swipeable process steps on phones; motion turns off with reduced motion.
- All images (Unsplash demos), team names and portraits, project names and figures, open roles, home-page stats
- Leadership titles and bios (marked `CONFIRM`)
- "Our story" chapters on `/about`

## Not wired yet

- **Forms** validate in the browser: required fields, email and phone format, CV PDF/Word up to 5 MB, honeypot field, consent. On submit they show a thank-you message but send nothing. They still need a backend that emails the main inbox, saves to the admin, sends the auto-reply and adds Turnstile/reCAPTCHA.
- **GA4** loads nowhere yet. The cookie banner stores the choice, and `main.ts` marks where GA4 should load on "Accept all".
- **Admin panel**: the brief asks for WordPress with custom fields. Either port these templates to a WP theme or read WP content into Astro at build time.

## Credits

- Facade, paving, stone, rock, grass, shore and boulder textures and the sky (`public/tex/`) are from [Poly Haven](https://polyhaven.com), CC0 (public domain, no attribution required), resized and converted to WebP.
- `public/tex/water_nor.webp` is the water normal map from the three.js examples (MIT licence).
- The bay scene is modelled after public stock footage of the Bandra–Worli Sea Link (Pexels); no footage is used on the site.
- The ten buildings, the city and the water ripples are generated in code; no third-party models.

## Motion and performance notes

- The hero 3D starts after the page has loaded and gone idle on desktop (after the intro on a first visit), and on the first touch or scroll on phones. Until then, and with reduced motion, Save-Data/2G or no WebGL, a rendered poster (`public/hero-poster.webp`) shows. It pauses when off screen. Integrated GPUs get a lower resolution and lighter shadows.
- The scroll story builds its bay scene only when the visitor scrolls to it; `public/story-poster.webp` (a render of the opening shot) shows until then.
- On weaker GPUs ("medium" tier) the story lowers its resolution, draws a smaller water reflection and less grass, and redraws sun shadows at most a few times a second. On this machine's Intel UHD it runs at about 20 fps.
- The intro plays once per session, on screens 900px and wider, and never with reduced motion. All of its movement is transform and opacity.
- On phones, sections below the first screen use `content-visibility: auto`, so their layout is skipped until they come near the screen.
- Intro text uses CSS animations from first paint, so the headline does not wait on JavaScript.
- Lighthouse (local production build, 20 Dec 2026, brief palette and fonts): mobile Performance home 95, About 99, Projects 98, Contact 98; desktop 100 on all four. Accessibility, Best Practices and SEO 100. Re-run on the real host with real images before launch. GSAP and Lenis load only on screens 900px and wider (`src/scripts/motion.ts`).
- Smoothness: on integrated graphics the 3D story drops bloom and uses single-pass FXAA instead of SMAA, and lowers its resolution until frames take under ~21 ms (about 45 fps on the Intel UHD test laptop, up from ~30). Strong GPUs keep the full pipeline.
- Responsive check: every page at 320, 375, 414, 768, 1024, 1280 and 1920px with no sideways overflow or cut-off text.
