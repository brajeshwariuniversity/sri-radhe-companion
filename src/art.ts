// Pictures for the Goloka stage. Put your own picture as public/img/c_<name>.jpg (e.g. c_vrinda.jpg) and add it here.
const PORTRAIT: Record<string, string> = {
  radhe: 'radhe.jpg', krsna: 'c_krsna.jpg', subala: 'c_sakha.jpg', madhumangala: 'c_sakha.jpg', sakhas: 'c_sakha.jpg',
  lalita: 's_lalita.jpg', visakha: 's_visakha.jpg', citra: 's_citra.jpg', indulekha: 's_indulekha.jpg',
  campakalata: 's_campakalata.jpg', rangadevi: 's_rangadevi.jpg', tungavidya: 's_tungavidya.jpg', sudevi: 's_sudevi.jpg',
};
export const portrait = (who: string) => (PORTRAIT[who] ? './img/' + PORTRAIT[who] : null);
export const RADHE_FACES = ['./img/radhe.jpg', './img/radhe2.jpg', './img/c_radhe3.jpg'];

// scene pictures by chapter of Govinda-līlāmṛta (others use the period's own picture)
const SCENE: Record<number, string> = {
  1: 'sc_couple', 8: 'sc_sakhis', 9: 'sc_sakhis_couple', 10: 'sc_sakhis_couple', 11: 'sc_sakhis2', 12: 'sc_sakhis_couple', 13: 'sc_sakhis_couple',
  14: 'sc_sakhis_couple', 15: 'sc_picnic', 16: 'sc_sakhis', 17: 'sc_sakhis', 18: 'sc_sun', 19: 'sc_friends', 21: 'sc_couple', 22: 'sc_sakhis_couple', 23: 'sc_sakhis_couple',
};
export const sceneArt = (ch: number | undefined, period: string) => (ch && SCENE[ch] ? `./img/${SCENE[ch]}.jpg` : `./img/k_${period}.jpg`);

// where each person's face is in a scene picture (fraction of width, height), so the camera can move to whoever speaks
type Faces = Record<string, [number, number]>;
export const FACES: Record<string, Faces> = {
  sc_sakhis_couple: { krsna: [0.36, 0.3], radhe: [0.55, 0.3], lalita: [0.17, 0.17], visakha: [0.82, 0.2], citra: [0.1, 0.38], campakalata: [0.85, 0.32], tungavidya: [0.13, 0.62], indulekha: [0.93, 0.55] },
  sc_sakhis: { krsna: [0.43, 0.42], radhe: [0.55, 0.45], lalita: [0.2, 0.35], visakha: [0.47, 0.23], citra: [0.85, 0.33], campakalata: [0.9, 0.55], tungavidya: [0.3, 0.5] },
  sc_sakhis2: { radhe: [0.4, 0.33], lalita: [0.12, 0.33], visakha: [0.68, 0.38] },
  sc_sun: { radhe: [0.4, 0.32], lalita: [0.11, 0.32], visakha: [0.25, 0.33] },
  sc_picnic: { krsna: [0.33, 0.3], radhe: [0.7, 0.3] },
  sc_couple: { krsna: [0.44, 0.3], radhe: [0.67, 0.52] },
  sc_friends: { subala: [0.3, 0.4], madhumangala: [0.3, 0.4], sakhas: [0.3, 0.4], krsna: [0.55, 0.4] },
};
const SAKHIS = ['lalita', 'visakha', 'citra', 'campakalata', 'tungavidya', 'indulekha', 'rangadevi', 'sudevi', 'rupa', 'tulasi', 'kundalata', 'vrinda', 'kasturi', 'sakhis', 'nandimukhi', 'dhanistha'];
// the face to look at for a speaker in this scene; other sakhīs borrow a sakhī face; null = wide shot
export function faceFor(scene: string, who: string): [number, number] | null {
  const f = FACES[scene]; if (!f) return null;
  if (f[who]) return f[who];
  if (SAKHIS.includes(who) || who.startsWith('n:')) {
    const sakhiFaces = Object.entries(f).filter(([k]) => SAKHIS.includes(k));
    if (sakhiFaces.length) { let h = 0; for (const c of who) h = (h * 31 + c.charCodeAt(0)) >>> 0; return sakhiFaces[h % sakhiFaces.length][1]; }
  }
  return null;
}
export const sceneKey = (ch: number | undefined) => (ch && SCENE[ch]) || '';
