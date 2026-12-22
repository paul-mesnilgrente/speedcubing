import i18next from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The words of the lessons, one file per language, loaded only when a lesson page is opened. */
const files = import.meta.glob<{ default: Record<string, unknown> }>('./text/*.json');
const NAMESPACE = 'courses';

async function load(language: string): Promise<void> {
  const file = files[`./text/${language}.json`];
  if (!file || i18next.hasResourceBundle(language, NAMESPACE)) return;
  i18next.addResourceBundle(language, NAMESPACE, (await file()).default);
}

/** Looks up the text of a lesson, or null while it loads. English fills in for a missing language. */
export function useCourseText(): ((key: string) => string) | null {
  const { i18n } = useTranslation();
  const { language } = i18n;
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    void Promise.all([load(language), load('en')]).then(() => !stop && setReady(language));
    return () => {
      stop = true;
    };
  }, [language]);
  return ready === language ? (key) => i18n.t(key, { ns: NAMESPACE }) : null;
}
