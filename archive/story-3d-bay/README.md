# Archived: 3D Sea Link story scene

The home page story used to be a live Three.js scene of Mumbai's bay (Bandra headland, the sea
link, Worli skyline), driven by scroll. On 21 Dec 2026 it was replaced by scroll-scrubbed aerial
footage (`public/video/`). Everything needed to bring the 3D version back is kept here, outside the
build:

- `src/components/Story.astro` — the section as it was (markup, scroll script, styles)
- `src/scripts/story/` — the engine, bay, water, foliage, atmosphere and post-processing code
- `public/story-poster.webp` and `public/tex/*` — the poster and the textures only this scene used

To restore: move `src/scripts/story/` back to `src/scripts/story/`, the files under `public/` back
to `public/`, and replace `src/components/Story.astro` with the copy here.
