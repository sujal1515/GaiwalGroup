// DEMO amenities and photos (Unsplash). Swap for the project's own renders.
export interface Amenity {
  name: string;
  line: string;
  img: string; // file name in public/img/p
  id: string; // where it came from on Unsplash (scripts/fetch-photos.mjs)
}
// The seven amenities the client listed (Website feedback, Dec 2026), in their order.
export const amenities: Amenity[] = [
  { name: 'Sky lounge', line: 'Double-height living, open to the sea.', img: 'amenity-lounge', id: '1600573472550-8090b5e0745e' },
  { name: 'Banquet hall', line: 'For the evenings that matter.', img: 'amenity-banquet', id: '1464366400600-7168b8af9bc3' },
  { name: 'Lobby & concierge', line: 'A calm arrival, and someone to help.', img: 'amenity-lobby', id: '1621293954908-907159247fc8' },
  { name: 'Pool', line: 'Water that runs out to the horizon.', img: 'amenity-pool', id: '1571003123894-1f0594d2b5d9' },
  { name: 'Café', line: 'Coffee downstairs, neighbours around.', img: 'amenity-cafe', id: '1554118811-1e0d58224f24' },
  { name: 'Gym', line: 'Daylight, good kit and room to train.', img: 'amenity-gym', id: '1534438327276-14e5300c3a48' },
  { name: 'Coworking space', line: 'A quiet desk without the commute.', img: 'amenity-coworking', id: '1600508774634-4e11d34730e2' },
];
export const amenityUrl = (img: string, w: number) => `/img/p/${img}-${w}.webp`; // 600, 900 or 1200
