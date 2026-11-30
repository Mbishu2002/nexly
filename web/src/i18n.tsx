/* French first (the source), English checked against it by type. */

import { createContext, useContext, useState } from "react";

const fr = {
  brand: "Nexly",
  switchTo: "English",
  signOut: "Se déconnecter",
  signIn: "Se connecter",
  hello: "Bonjour",
  balance: "Crédits Pass",
  balanceLine: "Crédits Pass : {n}",

  heroTitle: "Achetez vos cours Nexly",
  heroLead:
    "Un Pass, c'est un crédit par cours en direct avec un enseignant, à réserver dans l'app. Payez par Mobile Money, MTN ou Orange.",
  packagesTitle: "Choisissez un Pass",
  lesson: "cours",
  lessons: "cours",
  perLesson: "soit {price} par cours",
  trialName: "Cours d'essai",
  packName: "Pack de {n} cours",
  bestValue: "Meilleur prix",
  choose: "Choisir",
  packagesError: "Les offres n'ont pas pu être chargées. Réessayez dans un instant.",
  howTitle: "Comment ça marche",
  how1: "Choisissez un Pass et payez par Mobile Money.",
  how2: "Les crédits arrivent sur votre compte Nexly.",
  how3: "Ouvrez l'app Nexly et réservez vos cours avec ces crédits.",

  authTitleIn: "Connectez-vous pour payer",
  authTitleUp: "Créez votre compte",
  authLead: "Le même compte que dans l'app : les crédits achetés ici y apparaissent.",
  name: "Nom",
  email: "E-mail",
  password: "Mot de passe",
  passwordHint: "8 caractères minimum",
  submitIn: "Se connecter",
  submitUp: "Créer le compte",
  toUp: "Pas encore de compte ? Créez-en un",
  toIn: "Déjà un compte ? Connectez-vous",
  badCredentials: "E-mail ou mot de passe incorrect.",
  emailTaken: "Un compte utilise déjà cet e-mail. Connectez-vous.",
  oauthHint: "Compte créé avec Google ou Apple dans l'app ? Le paiement web arrive bientôt pour ces comptes ; en attendant, écrivez-nous.",

  checkoutTitle: "Paiement",
  phone: "Numéro Mobile Money",
  phoneHint: "MTN ou Orange, 9 chiffres, ex. 6 70 00 00 00",
  phoneInvalid: "Entrez un numéro camerounais à 9 chiffres commençant par 6.",
  pay: "Payer {price}",
  payNote: "Vous allez être redirigé vers Fapshi, notre prestataire de paiement, pour confirmer sur votre téléphone.",
  back: "Retour",
  unknownPackage: "Cette offre n'existe pas.",
  providerError: "Le service de paiement ne répond pas. Réessayez dans quelques minutes.",

  returnPending: "Paiement en cours de confirmation",
  returnPendingLead: "Validez le paiement sur votre téléphone si ce n'est pas déjà fait. Cette page se met à jour toute seule.",
  returnSuccess: "Paiement reçu",
  returnSuccessLead: "{n} crédit(s) ajouté(s). Votre solde : {balance} crédit(s).",
  returnNext: "Ouvrez l'app Nexly pour réserver vos cours.",
  returnFailed: "Le paiement n'a pas abouti",
  returnFailedLead: "Aucun montant n'a été débité. Vous pouvez réessayer.",
  returnSlow: "La confirmation prend plus de temps que prévu. Vos crédits arriveront dès que Fapshi confirme ; vous pouvez fermer cette page.",
  tryAgain: "Réessayer",
  buyMore: "Acheter d'autres cours",
  missingPayment: "Paiement introuvable.",

  tooMany: "Trop de tentatives. Patientez une minute.",
  network: "Connexion impossible. Vérifiez votre réseau.",
  generic: "Une erreur est survenue. Réessayez.",
  help: "Aide",
  privacy: "Confidentialité",
};

export type Strings = { [K in keyof typeof fr]: string };

const en: Strings = {
  brand: "Nexly",
  switchTo: "Français",
  signOut: "Sign out",
  signIn: "Sign in",
  hello: "Hello",
  balance: "Pass credits",
  balanceLine: "Pass credits: {n}",

  heroTitle: "Buy your Nexly lessons",
  heroLead:
    "A Pass is one credit per live lesson with a teacher, booked in the app. Pay by Mobile Money, MTN or Orange.",
  packagesTitle: "Choose a Pass",
  lesson: "lesson",
  lessons: "lessons",
  perLesson: "{price} per lesson",
  trialName: "Trial lesson",
  packName: "{n}-lesson pack",
  bestValue: "Best value",
  choose: "Choose",
  packagesError: "Packages could not be loaded. Try again in a moment.",
  howTitle: "How it works",
  how1: "Choose a Pass and pay by Mobile Money.",
  how2: "The credits arrive on your Nexly account.",
  how3: "Open the Nexly app and book lessons with them.",

  authTitleIn: "Sign in to pay",
  authTitleUp: "Create your account",
  authLead: "The same account as in the app: credits bought here show up there.",
  name: "Name",
  email: "Email",
  password: "Password",
  passwordHint: "At least 8 characters",
  submitIn: "Sign in",
  submitUp: "Create account",
  toUp: "No account yet? Create one",
  toIn: "Already have an account? Sign in",
  badCredentials: "Wrong email or password.",
  emailTaken: "An account already uses this email. Sign in instead.",
  oauthHint: "Created your account with Google or Apple in the app? Web payment for those accounts is coming soon; until then, write to us.",

  checkoutTitle: "Payment",
  phone: "Mobile Money number",
  phoneHint: "MTN or Orange, 9 digits, e.g. 6 70 00 00 00",
  phoneInvalid: "Enter a 9-digit Cameroonian number starting with 6.",
  pay: "Pay {price}",
  payNote: "You will be sent to Fapshi, our payment provider, to confirm on your phone.",
  back: "Back",
  unknownPackage: "This package does not exist.",
  providerError: "The payment service is not answering. Try again in a few minutes.",

  returnPending: "Confirming your payment",
  returnPendingLead: "Approve the payment on your phone if you have not yet. This page updates on its own.",
  returnSuccess: "Payment received",
  returnSuccessLead: "{n} credit(s) added. Your balance: {balance} credit(s).",
  returnNext: "Open the Nexly app to book your lessons.",
  returnFailed: "The payment did not go through",
  returnFailedLead: "Nothing was charged. You can try again.",
  returnSlow: "Confirmation is taking longer than usual. Your credits will arrive as soon as Fapshi confirms; you can close this page.",
  tryAgain: "Try again",
  buyMore: "Buy more lessons",
  missingPayment: "Payment not found.",

  tooMany: "Too many attempts. Wait a minute.",
  network: "Cannot connect. Check your network.",
  generic: "Something went wrong. Try again.",
  help: "Help",
  privacy: "Privacy",
};

export type Locale = "fr" | "en";
const dictionaries: Record<Locale, Strings> = { fr, en };

/** `t("perLesson", { price: "6 000 FCFA" })` */
type T = (key: keyof Strings, vars?: Record<string, string | number>) => string;

const Ctx = createContext<{ locale: Locale; t: T; toggle: () => void } | null>(null);

function initialLocale(): Locale {
  const saved = localStorage.getItem("nexly.locale");
  if (saved === "fr" || saved === "en") return saved;
  return navigator.language.toLowerCase().startsWith("en") ? "en" : "fr";
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const t: T = (key, vars) =>
    Object.entries(vars ?? {}).reduce(
      (s, [k, v]) => s.replaceAll(`{${k}}`, String(v)),
      dictionaries[locale][key],
    );
  const toggle = () => {
    const next = locale === "fr" ? "en" : "fr";
    localStorage.setItem("nexly.locale", next);
    document.documentElement.lang = next;
    setLocale(next);
  };
  document.documentElement.lang = locale;
  return <Ctx.Provider value={{ locale, t, toggle }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}

/** 30000 -> "30 000 FCFA" (fr) / "30,000 FCFA" (en). */
export function formatXaf(amount: number, locale: Locale): string {
  return `${new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB").format(amount)} FCFA`;
}
