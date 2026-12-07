import type { Language } from '../types/index.ts';
import { en, type Dictionary } from './en.ts';
import { pcm } from './pcm.ts';

const DICTIONARIES: Record<Language, Dictionary> = { en, pcm };

export function getDictionary(lang: Language): Dictionary {
  return DICTIONARIES[lang] ?? en;
}

export function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [key, val]) => acc.replaceAll(`{${key}}`, String(val)),
    template
  );
}
