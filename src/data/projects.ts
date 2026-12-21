// The client's project images (Content Files/03 Project images). By the client's rule the site shows
// IMAGE + LOCATION ONLY: no names, companies, statuses, years or filters, and every image is labelled
// "Artist's impression". Images 02, 03 and 06 are blurred on purpose. 04 (a college) and 06 (a
// school) are confidential: location only.
export interface Project {
  image: string; // public/img/<image>-<w>.webp
  location: string;
  ratio: number; // height / width of the original
}

export const projects: Project[] = [
  { image: 'project-01', location: 'Warje, Pune', ratio: 0.75 },
  { image: 'project-02', location: 'Baner, Pune', ratio: 1.1855 },
  { image: 'project-03', location: 'Location to be confirmed', ratio: 1.5293 }, // CONFIRM location
  { image: 'project-04', location: 'Bandra, Mumbai', ratio: 0.6667 },
  { image: 'project-05', location: 'Location to be confirmed', ratio: 0.6667 }, // CONFIRM location
  { image: 'project-06', location: 'Sanpada, Navi Mumbai', ratio: 0.6667 },
];

export const IMPRESSION = 'Artist’s impression';
