// DEMO amenities and photos (Unsplash). Swap for the project's own renders.
export interface Amenity {
  name: string;
  line: string;
  img: string; // the id of a picture in the media library
}
// The seven amenities the client listed (Website feedback, Dec 2026), in their order.
export const amenities: Amenity[] = [
  { name: 'Sky lounge', line: 'Double-height living, open to the sea.', img: 'amenity-lounge' },
  { name: 'Banquet hall', line: 'For the evenings that matter.', img: 'amenity-banquet' },
  { name: 'Lobby & concierge', line: 'A calm arrival, and someone to help.', img: 'amenity-lobby' },
  { name: 'Pool', line: 'Water that runs out to the horizon.', img: 'amenity-pool' },
  { name: 'Café', line: 'Coffee downstairs, neighbours around.', img: 'amenity-cafe' },
  { name: 'Gym', line: 'Daylight, good kit and room to train.', img: 'amenity-gym' },
  { name: 'Coworking space', line: 'A quiet desk without the commute.', img: 'amenity-coworking' },
];
