import i18n, { type BackendModule } from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { SITE } from '@shared/site';

export const SUPPORTED_LANGUAGES = ['en', 'cs', 'sk'] as const;

const isSupported = (code: string | undefined): boolean =>
  (SUPPORTED_LANGUAGES as readonly string[]).includes((code ?? '').split('-')[0]);

/** Each language is its own chunk, fetched when it is first used. */
const lazyLocales: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: (language, _namespace, callback) => {
    import(`./locales/${language}.json`).then(
      (module: { default: Record<string, unknown> }) => callback(null, module.default),
      (error: Error) => callback(error, false),
    );
  },
};

// Screen readers and the browser's hyphenation pick the language from <html lang>.
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = i18n.resolvedLanguage ?? lng;
});

/** Resolves once the user's language is loaded; render after it, so no text shows as its key. */
export const i18nReady = i18n
  .use(lazyLocales)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // Every key is in every locale, so a supported language needs no fallback loaded beside it.
    fallbackLng: (code) => (isSupported(code) ? [] : ['en']),
    load: 'languageOnly',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    interpolation: {
      escapeValue: false,
      defaultVariables: { appName: SITE.NAME, mcpUrl: SITE.MCP_URL },
    },
    detection: {
      order: ['localStorage', 'querystring', 'navigator'],
      lookupLocalStorage: 'i18nextLng',
      caches: ['localStorage'],
    },
  });

export default i18n;
