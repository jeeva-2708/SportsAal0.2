// Colour themes & score bar styles shared by the Sportsaal Score studio and OBS overlay.

export const SCORE_THEMES = {
  orig: { label: "Season's own colours", a: '#8a8f98', b: '#d9dde3' },
  sportsaal: { label: 'Sportsaal', a: '#e3211c', b: '#3f0a0a' },
  csk: { label: 'CSK yellow', a: '#fdb913', b: '#0b3c8c' },
  mi: { label: 'MI blue', a: '#0a4ea1', b: '#c9a24b' },
  rcb: { label: 'RCB red', a: '#d1171b', b: '#111111' },
  kkr: { label: 'KKR purple', a: '#3a225d', b: '#f2c230' },
  srh: { label: 'SRH orange', a: '#f26522', b: '#151515' },
  rr: { label: 'RR pink', a: '#e4127b', b: '#1c2c6b' },
  dc: { label: 'DC blue', a: '#17449b', b: '#d71920' },
  pbks: { label: 'PBKS red', a: '#d71920', b: '#c0c4c8' },
  gt: { label: 'GT navy', a: '#1b2133', b: '#c8a55a' },
  lsg: { label: 'LSG teal', a: '#0057e2', b: '#f28b00' },
};

export const SCORE_LAYOUTS = [
  ['classic', 'Sportsaal classic'],
  ['y2008', '2008'],
  ['y2010', '2009\u201310'],
  ['y2013', '2011\u201313'],
  ['y2015', '2014\u201315'],
  ['y2017', '2016\u201317'],
  ['y2019', '2018\u201320'],
  ['y2022', '2021\u201322'],
  ['y2024', '2023\u201324'],
  ['y2025', '2025\u201326'],
];

export const SCORE_LAYOUT_COLOURS = {
  classic: ['#e3211c', '#3f0a0a'],
  y2008: ['#123f9c', '#e0b030'],
  y2010: ['#1c4fa3', '#c3ccd8'],
  y2013: ['#1273c4', '#ffffff'],
  y2015: ['#0d4fa8', '#f6c21c'],
  y2017: ['#d3202a', '#0f1a3d'],
  y2019: ['#fdb913', '#0b3c8c'],
  y2022: ['#5cc8f0', '#ec4b9a'],
  y2024: ['#4b2a8f', '#c9a227'],
  y2025: ['#4a1f8f', '#d1171b'],
};
