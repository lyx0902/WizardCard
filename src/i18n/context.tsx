import React, { createContext, useContext, useEffect, useMemo } from 'react';
import type { Language } from './types';

let activeLanguage: Language = 'zh';

export function getCurrentLanguage(): Language {
  return activeLanguage;
}

export function setCurrentLanguage(lang: Language): void {
  activeLanguage = lang;
}

export interface LanguageContextValue {
  lang: Language;
  isEn: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'zh',
  isEn: false,
  setLang: () => {},
  toggleLang: () => {},
});

export interface LanguageProviderProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  children: React.ReactNode;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  lang,
  onChangeLang,
  children,
}) => {
  activeLanguage = lang;

  useEffect(() => {
    activeLanguage = lang;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
      document.title =
        lang === 'en'
          ? 'WizardCard — Official Tabletop & Online Edition'
          : 'WizardCard · 巫师牌';
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      setLang: onChangeLang,
      toggleLang: () => onChangeLang(lang === 'zh' ? 'en' : 'zh'),
    }),
    [lang, onChangeLang],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
