import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import { getStoredLanguage, saveLanguage } from '../utils/languageStorage';

import en from './locales/en.json';
import zh from './locales/zh.json';

const resources = {
  en: {
    translation: en,
  },
  zh: {
    translation: zh,
  },
};

const initI18n = async () => {
  const storedLanguage = await getStoredLanguage();
  const defaultLanguage = storedLanguage || Localization.getLocales()[0]?.languageCode || 'en';

  await i18n
    .use(initReactI18next)
    .init({
      compatibilityJSON: 'v4',
      resources,
      lng: defaultLanguage,
      fallbackLng: 'en',
      interpolation: {
        escapeValue: false,
      },
    });

  // Save language choice if it was auto-detected
  if (!storedLanguage) {
    await saveLanguage(defaultLanguage);
  }
};

// Change language and persist the choice
export const changeLanguage = async (languageCode: string) => {
  await i18n.changeLanguage(languageCode);
  await saveLanguage(languageCode);
};

// Initialize i18n
initI18n();

export default i18n; 