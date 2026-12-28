// A file in the media library, and its address on the site. Used in the browser and on the server.
import type { MediaKind } from './schema.ts';

export interface Media {
  id: string; name: string; kind: MediaKind; ext: string; alt: string; folder: string;
  ratio: number; // height / width
  width: number; widths: number[]; // the sizes kept of a picture
  focusX: number; focusY: number; rev: number;
}
/** Every file of the library by its id. */
export type Library = Record<string, Media>;
export type MediaRow = Omit<Media, 'focusX' | 'focusY' | 'ratio'> & { ratio: string | number; focus_x: number; focus_y: number };
export const toMedia = (m: MediaRow): Media => ({ id: m.id, name: m.name, kind: m.kind, ext: m.ext, alt: m.alt, folder: m.folder, ratio: Number(m.ratio), width: m.width, widths: m.widths, focusX: m.focus_x, focusY: m.focus_y, rev: m.rev });

/** The nearest size at or above w, or the largest. scripts/media.mjs and pages/media/[file].ts use the same addresses. */
export const mediaUrl = (m: Media | undefined, w = 1600) => {
  if (!m) return '';
  if (m.kind !== 'image') return `/media/${m.id}-r${m.rev}.${m.ext}`;
  return `/media/${m.id}-r${m.rev}-${m.widths.find((x) => x >= w) ?? m.widths.at(-1)}.webp`;
};
export const focus = (m: Media | undefined) => (m && (m.focusX !== 50 || m.focusY !== 50) ? `${m.focusX}% ${m.focusY}%` : undefined);
