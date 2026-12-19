// DEMO amenities and photos (Unsplash). Swap for the project's own renders.
export interface Amenity {
  name: string;
  line: string;
  img: string; // Unsplash photo id
}
export const amenities: Amenity[] = [
  { name: 'Sky lounge', line: 'Double-height living, open to the sea.', img: '1600573472550-8090b5e0745e' },
  { name: 'Infinity pool', line: 'Water that runs out to the horizon.', img: '1571003123894-1f0594d2b5d9' },
  { name: 'Fitness centre', line: 'Daylight, good kit and room to train.', img: '1534438327276-14e5300c3a48' },
  { name: 'Banquet hall', line: 'For the evenings that matter.', img: '1519167758481-83f550bb49b3' },
  { name: 'Café', line: 'Coffee downstairs, neighbours around.', img: '1554118811-1e0d58224f24' },
  { name: 'Rooftop deck', line: 'Open sky at the top of the building.', img: '1445019980597-93fa8acb246c' },
  { name: 'Co-working', line: 'A quiet desk without the commute.', img: '1497366216548-37526070297c' },
  { name: 'Clubhouse pool', line: 'Lit for a late swim.', img: '1542314831-068cd1dbfeeb' },
];
export const amenityUrl = (id: string, w: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${Math.round(w * 0.625)}&q=72`;
