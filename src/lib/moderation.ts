const PROFANITY_LIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'motherfucker',
  'ashawo',
  'oloshi',
  'mumu',
  'thunder fire',
];

// Common Nigerian surnames & first names paired together to help warn against real full names
const COMMON_NG_NAMES = new Set([
  'adebayo', 'adeyemi', 'adewale', 'akinola', 'balogun', 'chinedu', 'chioma', 'chukwu',
  'emeka', 'eze', 'ibrahim', 'ifeanyi', 'kemi', 'musa', 'ngozi', 'nnamdi', 'nwosu',
  'obinna', 'okafor', 'okeke', 'okonkwo', 'okoro', 'olamide', 'olanrewaju', 'olawale',
  'oluwaseun', 'onwuka', 'sani', 'segun', 'tunde', 'uche', 'usman', 'yakubu', 'yusuf',
  'abubakar', 'adamu', 'ahmed', 'bello', 'garba', 'hassan', 'lawal', 'mohammed',
  'muhammad', 'suleiman', 'umar', 'zainab', 'amina', 'fatima', 'blessing', 'david',
  'samuel', 'michael', 'joseph', 'john', 'mary', 'grace', 'peace', 'joy', 'esther',
  'daniel', 'emmanuel', 'peter', 'paul', 'james', 'joshua', 'caleb', 'victoria',
]);

const PHONE_REGEX = /(?:\+?234|0)(?:70|80|81|90|91)\s?\d{3}\s?\d{4}/;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const NAMED_PERSON_REGEX =
  /\b(mr\.?|mrs\.?|ms\.?|miss|dr\.?|chief|alhaji|alhaja|pastor|engr\.?|barr\.?|prof\.?)\s+[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\b/;

export type NicknameValidationError =
  | 'too_short'
  | 'too_long'
  | 'invalid_chars'
  | 'real_name_pattern'
  | 'profanity'
  | 'contact_info'
  | null;

export function validateNickname(raw: string): NicknameValidationError {
  const clean = raw.trim();
  if (clean.length < 3) return 'too_short';
  if (clean.length > 20) return 'too_long';
  if (!/^[a-zA-Z0-9_-]+(?:\s[a-zA-Z0-9_-]+)?$/.test(clean)) return 'invalid_chars';

  const lower = clean.toLowerCase();
  if (PHONE_REGEX.test(clean) || EMAIL_REGEX.test(clean)) return 'contact_info';

  for (const word of PROFANITY_LIST) {
    const regex = new RegExp(`\\b${word.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower)) return 'profanity';
  }

  // Block titles like "Mr Tunde", "Chief Eze"
  if (/^(mr|mrs|ms|miss|dr|chief|alhaji|alhaja|pastor|engr|barr|prof)\.?\s/i.test(clean)) {
    return 'real_name_pattern';
  }

  // Block two-word capitalized "First Last" or two known Nigerian real names
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    const bothTitleCase = parts.every((p) => /^[A-Z][a-z]{2,}$/.test(p));
    const hasKnownName = parts.some((p) => COMMON_NG_NAMES.has(p.toLowerCase()));
    if (bothTitleCase || hasKnownName) {
      return 'real_name_pattern';
    }
  }

  // Also flag single exact common first name with no numbers/handle suffix
  if (parts.length === 1 && COMMON_NG_NAMES.has(lower)) {
    return 'real_name_pattern';
  }

  return null;
}

export type ContentModerationError =
  | 'profanity'
  | 'phone_number'
  | 'email_address'
  | 'named_person'
  | null;

export function moderateContent(raw: string): ContentModerationError {
  const clean = raw.trim();
  const lower = clean.toLowerCase();

  for (const word of PROFANITY_LIST) {
    const regex = new RegExp(`\\b${word.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower)) return 'profanity';
  }

  if (PHONE_REGEX.test(clean)) return 'phone_number';
  if (EMAIL_REGEX.test(clean)) return 'email_address';
  if (NAMED_PERSON_REGEX.test(clean)) return 'named_person';

  return null;
}

/** Generate a safe anonymous Nigerian street-style handle suggestion */
const HANDLE_PREFIXES = [
  'Mainland', 'Danfo', 'Ojuelegba', 'Wuse', 'Bodija', 'KanoRoad', 'PortCity',
  'CoalCity', 'Oshodi', 'Yaba', 'Gwarinpa', 'Zaria', 'Sapele', 'Onitsha',
];
const HANDLE_SUFFIXES = [
  'Worker', 'Watch', 'Voice', 'Hustler', 'Eye', 'Alert', 'Guard', 'Rider', 'Desk',
];

export function suggestAnonymousHandle(): string {
  const pre = HANDLE_PREFIXES[Math.floor(Math.random() * HANDLE_PREFIXES.length)];
  const suf = HANDLE_SUFFIXES[Math.floor(Math.random() * HANDLE_SUFFIXES.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${pre}${suf}${num}`.slice(0, 20);
}
