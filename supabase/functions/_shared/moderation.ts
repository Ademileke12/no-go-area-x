// Shared moderation and validation helpers for Supabase Edge Functions (Deno)

const PROFANITY_LIST = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'motherfucker',
  'ashawo', 'oloshi', 'ode', 'mumu', 'ewu', 'thunder fire',
];

// Nigerian phone formats (+234..., 234..., 070/080/081/090/091...)
const PHONE_REGEX = /(?:\+?234|0)(?:70|80|81|90|91)\s?\d{3}\s?\d{4}/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Flags naming specific individuals with honorifics/titles (e.g. "Mr. Chinedu Okafor", "Mrs Bola Adeyemi")
const NAMED_PERSON_REGEX =
  /\b(mr\.?|mrs\.?|ms\.?|miss|dr\.?|chief|alhaji|alhaja|pastor|engr\.?|barr\.?|prof\.?)\s+[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\b/g;

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

export function moderateText(input: string): ModerationResult {
  const normalized = input.trim();
  const lower = normalized.toLowerCase();

  for (const bad of PROFANITY_LIST) {
    const wordRegex = new RegExp(`\\b${bad.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (wordRegex.test(lower)) {
      return {
        allowed: false,
        reason: 'Please remove abusive or profane language before posting.',
      };
    }
  }

  if (PHONE_REGEX.test(normalized)) {
    return {
      allowed: false,
      reason: 'Phone numbers are not allowed. Protect privacy and stay anonymous.',
    };
  }

  if (EMAIL_REGEX.test(normalized)) {
    return {
      allowed: false,
      reason: 'Email addresses are not allowed in posts or comments.',
    };
  }

  if (NAMED_PERSON_REGEX.test(normalized)) {
    return {
      allowed: false,
      reason: 'Do not name private individuals (e.g. Mr/Mrs/Chief + Name). Describe the workplace or role instead.',
    };
  }

  return { allowed: true };
}

export function validateNickname(nickname: string): ModerationResult {
  const clean = nickname.trim();
  if (clean.length < 3 || clean.length > 20) {
    return { allowed: false, reason: 'Nickname must be between 3 and 20 characters.' };
  }
  if (!/^[a-zA-Z0-9_-]+(?:\s[a-zA-Z0-9_-]+)?$/.test(clean)) {
    return { allowed: false, reason: 'Use only letters, numbers, dashes, or underscores.' };
  }
  // Block "FirstName LastName" obvious real-name pattern
  if (/^[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}$/.test(clean)) {
    return { allowed: false, reason: 'This looks like a real full name. Pick a handle instead.' };
  }
  return moderateText(clean);
}

export function corsHeaders(origin?: string | null) {
  const allowed = Deno.env.get('ALLOWED_ORIGIN') || origin || '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}
