// The client's project images (Content Files/03 Project images). By the client's rule the site shows
// IMAGE + LOCATION ONLY: no names, companies, statuses, years or filters, and every image is labelled
// "Artist's impression". Names on signs are blurred on purpose. Bandra (a college) and Sanpada (a
// school) are confidential: location only. Numbers on the site follow this order.
export interface Project {
  image: string; // public/img/<image>-<w>.webp
  location: string;
  ratio: number; // height / width of the original
  standby?: boolean; // not confirmed yet: kept here, not shown anywhere
}

const all: Project[] = [
  { image: 'project-01', location: 'Warje, Pune', ratio: 0.75 },
  { image: 'project-02', location: 'Baner, Pune', ratio: 1.1855 },
  // on standby (client, 23 Dec 2026): once confirmed, set its location and remove "standby"
  { image: 'project-03', location: 'Location to be confirmed', ratio: 1.5293, standby: true },
  { image: 'project-04', location: 'Bandra, Mumbai', ratio: 0.6667 },
  { image: 'project-06', location: 'Sanpada, Navi Mumbai', ratio: 0.6667 },
  { image: 'project-daman', location: 'Daman', ratio: 0.5906 },
];
export const projects = all.filter((p) => !p.standby);

export const IMPRESSION = 'Artist’s impression';
