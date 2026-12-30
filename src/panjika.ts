// Today's Vaiṣṇava date: the tithi at sunrise in Śrī Māyāpur, the Vaiṣṇava month and the Gaurābda year.
// Computed here from low-precision sun and moon positions (Meeus) — good to about half an hour at a tithi's edge.
import { FESTIVALS } from './data/festivals';
const RAD = Math.PI / 180;
const norm = (x: number) => ((x % 360) + 360) % 360;
export type Place = 'mayapur' | 'vrindavan';
const PLACES: Record<Place, { lat: number; lon: number; en: string; hi: string }> = {
  mayapur: { lat: 23.4231, lon: 88.3884, en: 'Śrī Māyāpur', hi: 'श्री मायापुर' },
  vrindavan: { lat: 27.565, lon: 77.6593, en: 'Śrī Vṛndāvana', hi: 'श्री वृन्दावन' },
};

// Julian day from a JS time (ms)
const jd = (ms: number) => ms / 86400000 + 2440587.5;

function sunLon(j: number) { // apparent tropical longitude, degrees
  const T = (j - 2451545) / 36525;
  const L0 = 280.46646 + 36000.76983 * T, M = (357.52911 + 35999.05029 * T) * RAD;
  const C = (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const om = (125.04 - 1934.136 * T) * RAD;
  return norm(L0 + C - 0.00569 - 0.00478 * Math.sin(om));
}

// Meeus, Astronomical Algorithms, table 47.A: [D, M, M', F, Σl in 1e-6 degrees]
const ML: number[][] = [
  [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],
  [2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],
  [4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],
  [2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],[2,0,-1,2,-2602],[2,-1,-2,0,2390],[1,0,1,0,-2348],[2,-2,0,0,2236],
  [0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048],[2,0,1,-2,-1773],[2,0,0,2,-1595],[4,-1,-1,0,1215],[0,0,2,2,-1110],[3,0,-1,0,-892],
  [2,1,1,0,-810],[4,-1,-2,0,759],[0,2,-1,0,-713],[2,2,-1,0,-700],[2,1,-2,0,691],[2,-1,0,-2,596],[4,0,1,0,549],[0,0,4,0,537],
  [4,-1,0,0,520],[1,0,-2,0,-487],[2,1,0,-2,-399],[0,0,2,-2,-381],[1,1,1,0,351],[3,0,-2,0,-340],[4,0,-3,0,330],[2,-1,2,0,327],
  [0,2,1,0,-323],[1,1,-1,0,299],[2,0,3,0,294],
];
function moonLon(j: number) { // apparent tropical longitude, degrees (~0.003°)
  const T = (j - 2451545) / 36525;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) * RAD;
  const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) * RAD;
  const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * RAD;
  const F = (93.272095 + 483202.0175233 * T - 0.0036539 * T * T) * RAD;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let s = 0;
  for (const [d, m, mp, f, c] of ML) s += c * Math.sin(d * D + m * M + mp * Mp + f * F) * (m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E);
  const A1 = (119.75 + 131.849 * T) * RAD, A2 = (53.09 + 479264.29 * T) * RAD;
  s += 3958 * Math.sin(A1) + 1962 * Math.sin(Lp * RAD - F) + 318 * Math.sin(A2);
  const om = (125.04452 - 1934.136261 * T) * RAD;
  return norm(Lp + s / 1e6 - 0.00478 * Math.sin(om)); // + nutation in longitude, as the sun's apparent longitude has
}

const elong = (j: number) => norm(moonLon(j) - sunLon(j)); // 0..360: 12° per tithi
const ayanamsa = (j: number) => 23.853 + ((j - 2451545) / 365.25) * 0.013969; // Lahiri, degrees

// sunrise at Māyāpur on the given local calendar day (NOAA approximation), as a Julian day
function sunrise(y: number, m: number, d: number, at = PLACES.mayapur) {
  const j0 = jd(Date.UTC(y, m, d, 0, 0));
  const n = Math.ceil(j0 - 2451545 + 0.0008); // the day number of this date's noon
  const Js = n - at.lon / 360;
  const Mdeg = norm(357.5291 + 0.98560028 * Js), M = Mdeg * RAD;
  const C = 1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M);
  const lam = norm(Mdeg + C + 180 + 102.9372) * RAD;
  const Jt = 2451545 + Js + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * lam);
  const dec = Math.asin(Math.sin(lam) * Math.sin(23.44 * RAD));
  const cosw = (Math.sin(-0.833 * RAD) - Math.sin(at.lat * RAD) * Math.sin(dec)) / (Math.cos(at.lat * RAD) * Math.cos(dec));
  return Jt - Math.acos(Math.max(-1, Math.min(1, cosw))) / (2 * Math.PI);
}
function sunset(y: number, m: number, d: number, at = PLACES.mayapur) { // the same day's sunset: sunrise mirrored about solar noon
  const r = sunrise(y, m, d, at), noonApprox = r + 0.25;
  return r + 2 * (solarNoon(y, m, d, at) - r) + 0 * noonApprox;
}
function solarNoon(y: number, m: number, d: number, at = PLACES.mayapur) {
  const j0 = jd(Date.UTC(y, m, d, 0, 0)), n = Math.ceil(j0 - 2451545 + 0.0008), Js = n - at.lon / 360;
  const Mdeg = norm(357.5291 + 0.98560028 * Js), M = Mdeg * RAD;
  const C = 1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M);
  const lam = norm(Mdeg + C + 180 + 102.9372) * RAD;
  return 2451545 + Js + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * lam);
}

// the moment the elongation reaches `target` (0 = new moon), searching near j
function when(j: number, target: number) {
  for (let i = 0; i < 20; i++) { // bounds: Newton steps; the moon gains ~12.19° a day on the sun
    let diff = norm(elong(j) - target); if (diff > 180) diff -= 360;
    if (Math.abs(diff) < 1e-4) break;
    j -= diff / 12.19;
  }
  return j;
}

const MONTHS = {
  en: ['Viṣṇu', 'Madhusūdana', 'Trivikrama', 'Vāmana', 'Śrīdhara', 'Hṛṣīkeśa', 'Padmanābha', 'Dāmodara', 'Keśava', 'Nārāyaṇa', 'Mādhava', 'Govinda'],
  hi: ['विष्णु', 'मधुसूदन', 'त्रिविक्रम', 'वामन', 'श्रीधर', 'हृषीकेश', 'पद्मनाभ', 'दामोदर', 'केशव', 'नारायण', 'माधव', 'गोविन्द'],
};
const TITHI = {
  en: ['Pratipat', 'Dvitīyā', 'Tṛtīyā', 'Caturthī', 'Pañcamī', 'Ṣaṣṭhī', 'Saptamī', 'Aṣṭamī', 'Navamī', 'Daśamī', 'Ekādaśī', 'Dvādaśī', 'Trayodaśī', 'Caturdaśī'],
  hi: ['प्रतिपदा', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पञ्चमी', 'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी', 'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी'],
};

export type Panjika = { date: string; tithi: string; month: string; year: string; place: string; fast: boolean; festivals: string[]; big: string[]; fastNote: string; parana: string };

// tithi (0..29) at sunrise, and at aruṇodaya (96 minutes before sunrise), on a calendar day at a place
function dayTithi(y: number, m: number, d: number, at: { lat: number; lon: number }) {
  const sr = sunrise(y, m, d, at);
  return { sr, t: Math.floor(elong(sr) / 12), aruna: Math.floor(elong(sr - 96 / 1440) / 12) };
}
// Ekādaśī fast, by the Gauḍīya rule: an Ekādaśī touched by Daśamī at aruṇodaya is not kept — the fast moves to Dvādaśī;
// an Ekādaśī over two sunrises is kept on the second; one that touches no sunrise is kept on the Dvādaśī sunrise after Daśamī.
function fastDay(y: number, m: number, d: number, at: { lat: number; lon: number }) {
  const day = (k: number) => { const x = new Date(y, m, d + k); return dayTithi(x.getFullYear(), x.getMonth(), x.getDate(), at); };
  const ek = (t: number) => t % 15 === 10, das = (t: number) => t % 15 === 9, dva = (t: number) => t % 15 === 11;
  const today = day(0);
  // Pakṣavardhinī Mahādvādaśī: when the coming Pūrṇimā or Amāvasyā touches two sunrises, the fast is kept on Dvādaśī
  const paksavardhini = (k: number) => { for (let i = k + 2; i <= k + 5; i++) { const a = day(i).t, b = day(i + 1).t; if ((a === 14 && b === 14) || (a === 29 && b === 29)) return true; } return false; };
  // Jayā / Vijayā / Jayantī / Pāpanāśinī Mahādvādaśī: a Gaura Dvādaśī whose nakṣatra (Punarvasu, Śravaṇa, Rohiṇī, Puṣyā) lasts from its sunrise to the next
  const naks = (j: number) => Math.floor(norm(moonLon(j) - ayanamsa(j)) / (360 / 27)); // 0 = Aśvinī
  const nakDvadasi = (k: number) => { const a = day(k), b = day(k + 1); if (a.t !== 11) return false; const n = naks(a.sr); return [3, 6, 7, 21].includes(n) && naks(b.sr) === n; };
  if (ek(today.t)) {
    if (das(today.aruna)) return false;        // viddhā: kept tomorrow instead
    if (ek(day(1).t)) return false;            // two Ekādaśī sunrises: the second one
    return !paksavardhini(0) && !nakDvadasi(1);
  }
  if (dva(today.t)) {
    const y1 = day(-1);
    if (ek(y1.t) && das(y1.aruna)) return true; // yesterday's Ekādaśī was viddhā
    if (ek(y1.t) && !ek(day(-2).t) && paksavardhini(-1)) return true;
    if (ek(y1.t) && !ek(day(-2).t) && !das(y1.aruna) && nakDvadasi(0)) return true;
    if (das(y1.t)) return true;                 // Ekādaśī touched no sunrise
  }
  return false;
}

// the lunar month of a sunrise moment: index 0 = Viṣṇu … 11 = Govinda, and whether it is an extra (adhika) month
function monthOf(sr: number) {
  const e = elong(sr), gaura = e < 180;
  const nm = when(gaura ? sr - e / 12.19 : sr + (360 - e) / 12.19, 0); // the new moon inside this pūrṇimānta month
  const sign = (j: number) => Math.floor(norm(sunLon(j) - ayanamsa(j)) / 30); // 0 = Meṣa … 11 = Mīna
  const s0 = sign(nm), s1 = sign(when(nm + 29.5, 0));
  return { idx: (s0 + 1) % 12, adhika: s0 === s1 }; // Mīna at the new moon → Viṣṇu (Caitra); no saṅkrānti → adhika
}

const EKADASI = { // [Kṛṣṇa, Gaura] by month; the last pair is for the adhika (Puruṣottama) month
  en: [['Pāpamocanī', 'Kāmadā'], ['Varūthinī', 'Mohinī'], ['Aparā', 'Pāṇḍava Nirjalā'], ['Yoginī', 'Śayana'], ['Kāmikā', 'Pavitrāropaṇī'], ['Annadā', 'Pārśva'],
    ['Indirā', 'Pāśāṅkuśā'], ['Ramā', 'Utthāna'], ['Utpannā', 'Mokṣadā'], ['Saphalā', 'Putradā'], ['Ṣaṭ-tilā', 'Bhaimī'], ['Vijayā', 'Āmalakī'], ['Paramā', 'Padminī']],
  hi: [['पापमोचनी', 'कामदा'], ['वरूथिनी', 'मोहिनी'], ['अपरा', 'पाण्डव निर्जला'], ['योगिनी', 'शयन'], ['कामिका', 'पवित्रारोपणी'], ['अन्नदा', 'पार्श्व'],
    ['इन्दिरा', 'पाशाङ्कुशा'], ['रमा', 'उत्थान'], ['उत्पन्ना', 'मोक्षदा'], ['सफला', 'पुत्रदा'], ['षट्-तिला', 'भैमी'], ['विजया', 'आमलकी'], ['परमा', 'पद्मिनी']],
};

export function panjika(now = new Date(), hi = false, place: Place = 'vrindavan'): Panjika {
  const at = PLACES[place] || PLACES.vrindavan;
  const L = hi ? 'hi' : 'en';
  // the person's own calendar day; the tithi is the one at sunrise at the chosen place on that day
  const y = now.getFullYear(), mo = now.getMonth(), d = now.getDate();
  const day = (k: number) => { const x = new Date(y, mo, d + k); const r = dayTithi(x.getFullYear(), x.getMonth(), x.getDate(), at); return { ...r, ...monthOf(r.sr) }; };
  const today = day(0), yest = day(-1);
  const yd = new Date(y, mo, d - 1), yest0 = { y: yd.getFullYear(), m: yd.getMonth(), d: yd.getDate() };
  const t = today.t, gaura = t < 15, n = t % 15;
  const tithi = n === 14 ? (gaura ? (hi ? 'पूर्णिमा' : 'Pūrṇimā') : (hi ? 'अमावस्या' : 'Amāvasyā'))
    : `${gaura ? (hi ? 'गौर' : 'Gaura') : (hi ? 'कृष्ण' : 'Kṛṣṇa')} ${TITHI[L][n]}`;
  const { idx, adhika } = today;
  const month = adhika ? (hi ? 'पुरुषोत्तम (अधिक) मास' : 'Puruṣottama (adhika) month') : `${MONTHS[L][idx]} ${hi ? 'मास' : 'month'}`;
  // Gaurābda: begins with Viṣṇu month, after Gaura Pūrṇimā (Phālguna full moon), 1486 CE = year 0
  const year = y - 1486 - (mo <= 5 && idx >= 8 ? 1 : 0);
  const date = now.toLocaleDateString(hi ? 'hi-IN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fast = fastDay(y, mo, d, at);
  // the day's festivals: those of today's tithi (on its first sunrise only), and of a tithi that touched no sunrise (kṣaya)
  const LI = hi ? 3 : 2;
  const of = (m: number, tt: number, adh: boolean) => adh ? [] : FESTIVALS.filter((f) => f[0] === m && f[1] === tt).map((f) => f[LI]);
  const festivals: string[] = [];
  if (fast) festivals.push(`${EKADASI[L][adhika ? 12 : idx][gaura ? 1 : 0]} ${hi ? 'एकादशी' : 'Ekādaśī'}`);
  if (yest.t !== t) festivals.push(...of(idx, t, adhika));
  const tom = day(1);
  if (!tom.adhika && tom.idx === 3 && tom.t === 1 && t !== 1) festivals.push(hi ? 'गुण्डिचा-मार्जन' : 'Guṇḍicā-mārjana'); // the day before Ratha-yātrā
  // saṅkrānti days: the sun enters a new sidereal sign between yesterday's sunrise and today's
  const sign = (j: number) => Math.floor(norm(sunLon(j) - ayanamsa(j)) / 30);
  const sg = sign(today.sr), sgY = sign(yest.sr), sgT = sign(tom.sr);
  if (sg !== sgY && sg === 9) festivals.push(hi ? 'मकर संक्रान्ति — गंगासागर मेला' : 'Makara Saṅkrānti — Gaṅgā-sāgara Melā');
  if (sg !== sgY && sg === 0) festivals.push(hi ? 'तुलसी जल-दान आरम्भ (मेष संक्रान्ति)' : 'Tulasī jala-dāna begins (Meṣa Saṅkrānti)');
  if (sg === 0 && sgT === 0 && sign(day(2).sr) === 1) festivals.push(hi ? 'तुलसी जल-दान समाप्त' : 'Tulasī jala-dāna ends');
  if ((t - yest.t + 30) % 30 === 2) { const sk = (yest.t + 1) % 30; festivals.push(...(sk === 15 ? of(idx, sk, adhika) : of(yest.idx, sk, yest.adhika))); }
  const big = FESTIVALS.filter((f) => f[4] && festivals.includes(f[LI] as string)).map((f) => f[LI] as string);
  // half-fasts of the great appearance days, as the ISKCON calendar gives them
  const HALF: [RegExp, string, string][] = [
    [/^Gaura Pūrṇimā/, 'Fast till moonrise', 'चन्द्रोदय तक उपवास'], [/^Rāma Navamī/, 'Fast till sunset', 'सूर्यास्त तक उपवास'],
    [/^Nṛsiṁha Caturdaśī/, 'Fast till dusk', 'सन्ध्या तक उपवास'], [/^Śrī Kṛṣṇa Janmāṣṭamī/, 'Fast till midnight', 'मध्यरात्रि तक उपवास'],
    [/^Rādhāṣṭamī|^Appearance of Lord Balarāma|^Śrī Vāmana Dvādaśī|^Varāha Dvādaśī|^Nityānanda Trayodaśī|^Śrī Advaita Ācārya — appearance|^Nandotsava; Śrīla Prabhupāda|^Śrīla Bhaktisiddhānta Sarasvatī Ṭhākura — appearance|^Śrīla Bhaktivinoda Ṭhākura — appearance|^Śrīla Bhaktivinoda Ṭhākura, Śrī Gadādhara|^Śrīla Bhaktisiddhānta Sarasvatī Ṭhākura — disappearance|^Śrīla Prabhupāda — disappearance/, 'Fast till noon', 'दोपहर तक उपवास'],
  ];
  const en = FESTIVALS.filter((f) => festivals.includes(f[LI] as string)).map((f) => f[2] as string);
  const h = HALF.find(([r]) => en.some((x) => r.test(x)));
  const fastNote = fast ? '' : h ? (hi ? h[2] : h[1]) : '';
  // pāraṇa (breaking the Ekādaśī fast): from sunrise until a third of the daylight has passed, or Dvādaśī ends if sooner
  let parana = '';
  if (fastDay(yest0.y, yest0.m, yest0.d, at)) {
    const ss = sunset(y, mo, d, at), dayLen = ss - today.sr;
    let end = today.sr + dayLen / 3;
    if (t % 15 === 11) { const dvEnd = when(today.sr + ((12 * (t + 1)) - elong(today.sr)) / 12.19, norm(12 * (t + 1))); if (dvEnd > today.sr && dvEnd < end) end = dvEnd; }
    const clock = (j: number) => new Date((j - 2440587.5) * 86400000).toLocaleTimeString(hi ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    parana = hi ? `व्रत खोलें: ${clock(today.sr)} से ${clock(end)} तक` : `Break the fast from ${clock(today.sr)} to ${clock(end)}`;
  }
  return { date, tithi, month, year: `${hi ? 'गौराब्द' : 'Gaurābda'} ${year}`, place: hi ? at.hi : at.en, fast, festivals, big, fastNote, parana };
}
