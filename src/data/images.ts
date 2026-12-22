// DEMO IMAGES (Unsplash). Swap for the client's portraits, renders and site photos.
export const IMG = {
  towerUp: '1486406146926-c627a92ad1ab',
  aptBlue: '1545324418-cc1a3fa10c00',
  villaPool: '1512917774080-9991f1c4c750',
  houseEvening: '1600585154340-be6161a56a0c',
  housePool: '1600596542815-ffad4c1539a9',
  blueprintHands: '1503387762-592deb58ef4e',
  siteAerial: '1541888946425-d81bb19240f5',
  siteWorkers: '1504307651254-35680f356dfd',
  whiteArch: '1487958449943-2429e8be8625',
  skyline: '1480714378408-67cf0d13bc1b',
  towersUp: '1449157291145-7efd050a4d0e',
  aptFacade: '1460317442991-0ec209397118',
  officeEmpty: '1497366216548-37526070297c',
  office: '1497366811353-6870744d04b2',
  houseKey: '1560518883-ce09059eeffa',
  house: '1570129477492-45c003edd2be',
  skyline2: '1582407947304-fd86f028f716',
  gateway: '1529253355930-ddbe423a2ac7',
  marineDrive: '1567157577867-05ccb1388e66',
  aptBuildings: '1574362848149-11496d93a7c7',
  blueprint: '1503387837-b154d5074bd2',
  villa: '1613490493576-7fde63acd811',
  interior1: '1600607687939-ce8a6c25118c',
  interior2: '1600210492486-724fe5c67fb0',
  interior3: '1618221195710-dd6b41faaea6',
  // Indian homes (home page photo strip)
  homeSwing: '1692619223445-63d5d2c1ec18',
  homeLiving: '1682662046457-74fd5b199b92',
  homeBedroom: '1633605015660-b0f2dbad3bf2',
  homeFamily: '1787390629829-abb32b3025c5',
  homeDining: '1771328842284-e48b807ef747',
  homeConsole: '1787784492234-9063b22e2312',
  meeting: '1517245386807-bb43f82c33c4',
  team: '1556761175-5973dc0f32e7',
  handshake: '1521791136064-7986c2920216',
  openOffice: '1504384308090-c894fdcc538d',
  reflections: '1431576901776-e539bd916ba2',
  villaNight: '1416331108676-a22ccb276e35',
  buildingSky: '1448630360428-65456885c650',
  whiteBuilding: '1479839672679-a46483c0e7c8',
  towersGroup: '1464938050520-ef2270bb8ce8',
  cityDusk: '1534430480872-3498386e7856',
  // portraits
  p1: '1507003211169-0a1dd7228f2d',
  p2: '1500648767791-00dcc994a43e',
  p3: '1472099645785-5658abf4ff4e',
  p4: '1438761681033-6461ffad8d80',
  p5: '1494790108377-be9c29b29330',
  p6: '1519085360753-af0119f7cbe7',
  p7: '1566492031773-4f4e44671857',
  p8: '1573497019940-1c28c88b4f3e',
  p9: '1560250097-0b93528c311a',
  p10: '1580489944761-15a19d654956',
} as const;

export type ImgKey = keyof typeof IMG;

// The client's own images, converted to WebP at these widths (public/img/<key>-<w>.webp).
export const LOCAL: Record<string, number[]> = {"sandip-gaiwal":[240,480,800,1000],"jayant-gaiwal":[240,480,800,1000],"project-01":[480,800,1024],"project-02":[480,800,1046],"project-03":[480,800,837],"project-04":[480,800,1200,1536],"project-05":[480,800,1200,1536],"project-06":[480,800,1200,1536]};
/** the nearest local width at or above w (or the largest) */
export const localUrl = (key: string, w: number) => {
  const ws = LOCAL[key];
  return `/img/${key}-${ws.find((x) => x >= w) ?? ws[ws.length - 1]}.webp`;
};

export const imgUrl = (key: ImgKey | string, w = 1600, h?: number) => {
  if (LOCAL[key]) return localUrl(key, w);
  const id = (IMG as Record<string, string>)[key] ?? key;
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ''}&q=72`;
};
