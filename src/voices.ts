import { getSettings } from './store';
import cast from './data/cast.json';
export const CAST = cast as unknown as Record<string, { en: string; hi: string; g: string }>;

// Gemini voices: every one speaks Hindi. Defaults give each main character her own voice.
const DEFAULTS: Record<string, string> = {
  radhe: 'Sulafat', kasturi: 'Vindemiatrix', vrinda: 'Gacrux', narrator: 'Charon', lalita: 'Leda', visakha: 'Achernar', rupa: 'Despina',
  tulasi: 'Autonoe', citra: 'Kore', campakalata: 'Callirrhoe', tungavidya: 'Erinome', indulekha: 'Laomedeia',
  rangadevi: 'Pulcherrima', sudevi: 'Aoede', kundalata: 'Zephyr', nandimukhi: 'Gacrux', yasoda: 'Sadachbia',
  m_raga: 'Laomedeia', m_lavanga: 'Erinome', m_guna: 'Callirrhoe', m_rasa: 'Kore', m_vilasa: 'Zephyr', m_prema: 'Achernar', m_mani: 'Pulcherrima', m_suvarna: 'Gacrux', m_kama: 'Autonoe', m_ratna: 'Despina', m_gandha: 'Aoede', m_netra: 'Leda', m_padma: 'Vindemiatrix', m_lila: 'Sulafat', m_hema: 'Erinome',
  rasika: 'Leda', krsna: 'Orus', madhumangala: 'Puck', subala: 'Achird', balarama: 'Iapetus', nanda: 'Algenib',
};
export const TONES_F: [string, string, string][] = [['गर्म', 'Warm', 'Sulafat'], ['कोमल', 'Soft', 'Achernar'], ['सौम्य', 'Gentle', 'Vindemiatrix'], ['युवा', 'Youthful', 'Leda'], ['मधुर', 'Smooth', 'Despina']];
export const TONES_M: [string, string, string][] = [['गम्भीर', 'Firm', 'Orus'], ['चंचल', 'Upbeat', 'Puck'], ['कोमल', 'Soft', 'Achird'], ['मधुर', 'Smooth', 'Algieba'], ['युवा', 'Youthful', 'Zubenelgenubi']];
// all 30 Gemini voices (Google's own one-word description), grouped as they usually sound
export const VOICES_F: [string, string, string][] = [
  ['Sulafat', 'Warm', 'गर्म'], ['Achernar', 'Soft', 'कोमल'], ['Vindemiatrix', 'Gentle', 'सौम्य'], ['Leda', 'Youthful', 'युवा'], ['Despina', 'Smooth', 'मधुर'],
  ['Aoede', 'Breezy', 'हल्की'], ['Callirrhoe', 'Easy-going', 'सहज'], ['Autonoe', 'Bright', 'उजली'], ['Zephyr', 'Bright', 'चमकीली'], ['Kore', 'Firm', 'दृढ़'],
  ['Erinome', 'Clear', 'स्पष्ट'], ['Laomedeia', 'Upbeat', 'उल्लसित'], ['Gacrux', 'Mature', 'प्रौढ़'], ['Pulcherrima', 'Forward', 'मुखर'],
];
export const VOICES_M: [string, string, string][] = [
  ['Orus', 'Firm', 'गम्भीर'], ['Puck', 'Upbeat', 'चंचल'], ['Achird', 'Friendly', 'मित्रवत'], ['Algieba', 'Smooth', 'मधुर'], ['Zubenelgenubi', 'Casual', 'सहज'],
  ['Charon', 'Informative', 'ज्ञानपूर्ण'], ['Fenrir', 'Excitable', 'उत्साही'], ['Enceladus', 'Breathy', 'साँसों वाला'], ['Iapetus', 'Clear', 'स्पष्ट'], ['Umbriel', 'Easy-going', 'आरामदेह'],
  ['Algenib', 'Gravelly', 'खुरदरा'], ['Rasalgethi', 'Informative', 'बोधक'], ['Alnilam', 'Firm', 'ठोस'], ['Schedar', 'Even', 'सम'], ['Sadachbia', 'Lively', 'जीवन्त'], ['Sadaltager', 'Knowledgeable', 'विद्वान'],
];
export const gender = (who: string) => (CAST[who]?.g === 'm' ? 'm' : 'f');
export function voiceOf(who: string) {
  return getSettings().voices[who] || DEFAULTS[who] || (gender(who) === 'm' ? 'Iapetus' : 'Aoede');
}
// Hindi for the one-time speakers of Govinda-līlāmṛta, named only in English in the book
const N_HI: Record<string, string> = {
  'Durvāsā Muni': 'दुर्वासा मुनि', 'One carrier': 'एक वाहक', 'Another carrier': 'दूसरा वाहक', "Kṛṣṇa's parents": 'कृष्ण के माता-पिता',
  'Kundalatā and Lalitā': 'कुन्दलता और ललिता', 'An astrologer': 'एक ज्योतिषी', 'Jyeṣṭhā': 'ज्येष्ठा', 'Kancanavalli': 'काञ्चनवल्ली',
  'Candramukhī': 'चन्द्रमुखी', 'Campakavalli': 'चम्पकवल्ली', 'Campakavallī': 'चम्पकवल्ली', 'One sakhī': 'एक सखी', 'Another sakhī': 'दूसरी सखी',
  'Kāñcanalatā': 'काञ्चनलता', 'Mādhavī': 'माधवी', 'Vāsantī': 'वासन्ती', 'Six seasons': 'छह ऋतुएँ', 'One young gopī': 'एक युवा गोपी',
  'Śuka & Śārī': 'शुक और शारी', 'Rādhā & Kṛṣṇa': 'राधा और कृष्ण', 'Cows': 'गायें', 'Demigods': 'देवता', 'Mālatī': 'मालती',
  'Cowherders': 'ग्वाले', 'Raktaka': 'रक्तक', 'Mālatī vines': 'मालती लताएँ',
};
export function nameOf(who: string, hi: boolean) {
  if (who.startsWith('n:')) return (hi && N_HI[who.slice(2)]) || who.slice(2);
  return CAST[who]?.[hi ? 'hi' : 'en'] || who;
}
