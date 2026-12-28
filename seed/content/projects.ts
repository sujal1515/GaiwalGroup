// The client's project images (Content Files/03 Project images). By the client's rule the site shows
// IMAGE + LOCATION ONLY: no names, companies, statuses, years or filters, and every image is labelled
// "Artist's impression". Names on signs are blurred on purpose. Bandra (a college) and Sanpada (a
// school) are confidential: location only. Numbers on the site follow this order.
export interface Project {
  image: string; // the id of a picture in the media library
  location: string;
  standby?: boolean; // not confirmed yet: kept here, not shown anywhere
}

export const allProjects: Project[] = [
  { image: 'project-01', location: 'Warje, Pune' },
  { image: 'project-02', location: 'Baner, Pune' },
  // on standby (client, 23 Dec 2026): once confirmed, set its location and remove "standby"
  { image: 'project-03', location: 'Location to be confirmed', standby: true },
  { image: 'project-04', location: 'Bandra, Mumbai' },
  { image: 'project-06', location: 'Sanpada, Navi Mumbai' },
  { image: 'project-daman', location: 'Daman' },
];

export const IMPRESSION = 'Artist’s impression';
