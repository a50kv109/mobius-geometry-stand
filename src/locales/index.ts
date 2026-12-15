/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { en } from './en';
import { ru } from './ru';
import { uk } from './uk';
import type { LocaleCode, TranslationDictionary } from './types';

export type { LocaleCode, TranslationDictionary } from './types';

export const DEFAULT_LOCALE: LocaleCode = 'ru';
export const LOCALE_STORAGE_KEY = 'mobius-stand-lang';
export const SUPPORTED_LOCALES: readonly LocaleCode[] = ['ru', 'en', 'uk'] as const;

export const DICTIONARIES: Record<LocaleCode, TranslationDictionary> = {
  en,
  ru,
  uk,
};

export function isLocaleCode(value: unknown): value is LocaleCode {
  return value === 'en' || value === 'ru' || value === 'uk';
}

export function getDictionary(locale: LocaleCode): TranslationDictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
}

export function getStoredLocale(): LocaleCode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isLocaleCode(saved)) return saved;
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return DEFAULT_LOCALE;
}

export function saveLocale(locale: LocaleCode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}
