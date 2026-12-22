import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useSettings } from './lib/settings.ts';

/** Every file in src/locales is a language: add xx.json there and it shows up in the settings. */
const files = import.meta.glob<{ default: { language: string } }>('./locales/*.json', { eager: true });
const resources = Object.fromEntries(
  Object.entries(files).map(([path, m]) => [path.match(/([\w-]+)\.json$/)![1]!, { translation: m.default }]),
);
export const LANGUAGES = Object.entries(resources).map(([code, r]) => ({ code, name: r.translation.language }));

function detect(): string {
  const wanted = navigator.languages.map((l) => l.toLowerCase());
  for (const l of wanted) {
    const match = LANGUAGES.find(({ code }) => code.toLowerCase() === l || code.toLowerCase() === l.split('-')[0]);
    if (match) return match.code;
  }
  return 'en';
}
const chosen = () => {
  const { language } = useSettings.getState();
  return language && resources[language] ? language : detect();
};

i18next.use(initReactI18next).init({
  resources, lng: chosen(), fallbackLng: 'en', interpolation: { escapeValue: false },
});
const applyLanguage = () => {
  document.documentElement.lang = i18next.language;
};
applyLanguage();
i18next.on('languageChanged', applyLanguage);
useSettings.subscribe(() => {
  if (i18next.language !== chosen()) void i18next.changeLanguage(chosen());
});
export { i18next };
