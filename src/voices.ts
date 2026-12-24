import { getSettings } from './store';
import cast from './data/cast.json';
export const CAST = cast as unknown as Record<string, { en: string; hi: string; g: string }>;

// Gemini voices: every one speaks Hindi. Defaults give each main character her own voice.
const DEFAULTS: Record<string, string> = {
  radhe: 'Sulafat', vrinda: 'Vindemiatrix', narrator: 'Charon', lalita: 'Leda', visakha: 'Achernar', rupa: 'Despina',
  tulasi: 'Autonoe', citra: 'Kore', campakalata: 'Callirrhoe', tungavidya: 'Erinome', indulekha: 'Laomedeia',
  rangadevi: 'Pulcherrima', sudevi: 'Aoede', kundalata: 'Zephyr', nandimukhi: 'Gacrux', yasoda: 'Sadachbia',
  krsna: 'Orus', madhumangala: 'Puck', subala: 'Achird', balarama: 'Iapetus', nanda: 'Algenib',
};
export const TONES_F: [string, string, string][] = [['गर्म', 'Warm', 'Sulafat'], ['कोमल', 'Soft', 'Achernar'], ['सौम्य', 'Gentle', 'Vindemiatrix'], ['युवा', 'Youthful', 'Leda'], ['मधुर', 'Smooth', 'Despina']];
export const TONES_M: [string, string, string][] = [['गम्भीर', 'Firm', 'Orus'], ['चंचल', 'Upbeat', 'Puck'], ['कोमल', 'Soft', 'Achird'], ['मधुर', 'Smooth', 'Algieba'], ['युवा', 'Youthful', 'Zubenelgenubi']];
export const gender = (who: string) => (CAST[who]?.g === 'm' ? 'm' : 'f');
export function voiceOf(who: string) {
  return getSettings().voices[who] || DEFAULTS[who] || (gender(who) === 'm' ? 'Iapetus' : 'Aoede');
}
export function nameOf(who: string, hi: boolean) {
  if (who.startsWith('n:')) return who.slice(2);
  return CAST[who]?.[hi ? 'hi' : 'en'] || who;
}
