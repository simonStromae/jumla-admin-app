'use client';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import fr from './locales/fr.json';
import en from './locales/en.json';

const MESSAGES = { fr, en };

function get(obj, path) {
  const val = path.split('.').reduce((o, k) => o?.[k], obj);
  return val !== undefined ? val : path;
}

function getSavedLocale() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)locale=([^;]+)/);
    const saved = m?.[1];
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {}
  return null;
}

async function detectLocale() {
  const saved = getSavedLocale();
  if (saved) return saved;
  try {
    const res = await fetch('/api/geo-locale');
    const data = await res.json();
    if (data.locale === 'fr' || data.locale === 'en') return data.locale;
  } catch {}
  try {
    return (navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en';
  } catch {}
  return 'fr';
}

const Ctx = createContext({
  locale: 'fr',
  t: (k) => get(fr, k),
  setLocale: () => {},
});

export function LocaleProvider({ children }) {
  const [locale, setLocale_] = useState('fr');

  useEffect(() => {
    detectLocale().then((detected) => setLocale_(detected));
  }, []);

  const setLocale = useCallback((loc) => {
    setLocale_(loc);
    document.cookie = `locale=${loc}; max-age=${365 * 24 * 3600}; path=/; samesite=lax`;
  }, []);

  const t = useCallback((key, vars) => {
    let val = get(MESSAGES[locale] ?? fr, key);
    if (vars && typeof val === 'string') {
      Object.entries(vars).forEach(([k, v]) => {
        val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), v ?? '');
      });
    }
    return val;
  }, [locale]);

  return <Ctx.Provider value={{ locale, t, setLocale }}>{children}</Ctx.Provider>;
}

export const useLocale = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
