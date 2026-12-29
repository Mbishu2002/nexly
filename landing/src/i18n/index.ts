/* Routing and copy for the two site languages.
 *
 * French is the default and lives at the root; English lives under /en/.
 * Every page has a counterpart in the other language, and `alternate`
 * finds it, so the language switch always lands on the same page and each
 * page can declare its hreflang pair. */

export type Locale = "fr" | "en";
export const LOCALES: Locale[] = ["fr", "en"];

/** Store listings. Empty until the app is live: the badges then show as
 * "coming soon" and are not links. Fill these in at launch. */
export const STORE_LINKS = { ios: "", android: "" };

export const SUPPORT_EMAIL = "hello@nexly.app";

/** Page keys, and their path in each language. */
export const ROUTES = {
  home: { fr: "/", en: "/en/" },
  teach: { fr: "/enseigner/", en: "/en/teach/" },
  help: { fr: "/aide/", en: "/en/help/" },
  terms: { fr: "/conditions/", en: "/en/terms/" },
  privacy: { fr: "/confidentialite/", en: "/en/privacy/" },
  deleteAccount: { fr: "/supprimer-mon-compte/", en: "/en/delete-account/" },
  language: { fr: "/langues/", en: "/en/languages/" },
} as const;

export type RouteKey = keyof typeof ROUTES;

export function path(locale: Locale, key: RouteKey, slug?: string): string {
  const base = ROUTES[key][locale];
  return slug ? `${base}${slug}/` : base;
}

export function other(locale: Locale): Locale {
  return locale === "fr" ? "en" : "fr";
}

export const ui = {
  fr: {
    skip: "Aller au contenu",
    navLanguages: "Langues",
    navHow: "Comment ça marche",
    navTeach: "Enseigner",
    navHelp: "Aide",
    getApp: "Obtenir l'app",
    iWantToTeach: "Je veux enseigner",
    switchTo: "English",
    switchLabel: "Read this page in English",
    siteLang: "Langue du site",
    footContact: "Nous écrire",
    footTerms: "Conditions d'utilisation",
    footPrivacy: "Confidentialité",
    footDelete: "Supprimer mon compte",
    soon: "Bientôt",
    notifyMe: "Me prévenir du lancement",
    notifySubject: "Prévenez-moi du lancement de Nexly",
    tonalHint: "Langues à tons : la mélodie change le sens.",
    updated: "Dernière mise à jour",
  },
  en: {
    skip: "Skip to content",
    navLanguages: "Languages",
    navHow: "How it works",
    navTeach: "Teach",
    navHelp: "Help",
    getApp: "Get the app",
    iWantToTeach: "I want to teach",
    switchTo: "Français",
    switchLabel: "Lire cette page en français",
    siteLang: "Site language",
    footContact: "Write to us",
    footTerms: "Terms of use",
    footPrivacy: "Privacy",
    footDelete: "Delete my account",
    soon: "Coming soon",
    notifyMe: "Tell me when it launches",
    notifySubject: "Tell me when Nexly launches",
    tonalHint: "Tonal languages: the melody changes the meaning.",
    updated: "Last updated",
  },
} as const;

export type UI = (typeof ui)[Locale];
