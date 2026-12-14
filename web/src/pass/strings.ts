/* Copy for the Pass pages, which exist only on the web. French is the
 * source; English is checked against it by type. */

import { useI18n } from "../lib/i18n";

const fr = {
  heroTitle: "Achetez vos cours Nexly",
  heroLead: "Un Pass, c'est un crédit par cours en direct avec un enseignant. Payez par Mobile Money, MTN ou Orange.",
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
  how3: "Réservez vos cours avec ces crédits, ici ou dans l'app.",
  balanceLine: "Crédits Pass : {n}",
  signInToBuy: "Se connecter pour acheter",

  checkoutTitle: "Paiement",
  phone: "Numéro Mobile Money",
  phoneHint: "MTN ou Orange, 9 chiffres, ex. 6 70 00 00 00",
  phoneInvalid: "Entrez un numéro camerounais à 9 chiffres commençant par 6.",
  pay: "Payer {price}",
  payNote: "Vous allez être redirigé vers Fapshi, notre prestataire de paiement, pour confirmer sur votre téléphone.",
  unknownPackage: "Cette offre n'existe pas.",
  providerError: "Le service de paiement ne répond pas. Réessayez dans quelques minutes.",

  returnPending: "Paiement en cours de confirmation",
  returnPendingLead: "Validez le paiement sur votre téléphone si ce n'est pas déjà fait. Cette page se met à jour toute seule.",
  returnSuccess: "Paiement reçu",
  returnSuccessLead: "{n} crédit(s) ajouté(s). Votre solde : {balance} crédit(s).",
  returnFailed: "Le paiement n'a pas abouti",
  returnFailedLead: "Aucun montant n'a été débité. Vous pouvez réessayer.",
  returnSlow: "La confirmation prend plus de temps que prévu. Vos crédits arriveront dès que Fapshi confirme ; vous pouvez fermer cette page.",
  findTeacher: "Trouver un enseignant",
  tryAgain: "Réessayer",
  buyMore: "Acheter d'autres cours",
  missingPayment: "Paiement introuvable.",

  tooMany: "Trop de tentatives. Patientez une minute.",
  network: "Connexion impossible. Vérifiez votre réseau.",
  generic: "Une erreur est survenue. Réessayez.",
};

export type PassStrings = { [K in keyof typeof fr]: string };

const en: PassStrings = {
  heroTitle: "Buy your Nexly lessons",
  heroLead: "A Pass is one credit per live lesson with a teacher. Pay by Mobile Money, MTN or Orange.",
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
  how3: "Book lessons with them, here or in the app.",
  balanceLine: "Pass credits: {n}",
  signInToBuy: "Sign in to buy",

  checkoutTitle: "Payment",
  phone: "Mobile Money number",
  phoneHint: "MTN or Orange, 9 digits, e.g. 6 70 00 00 00",
  phoneInvalid: "Enter a 9-digit Cameroonian number starting with 6.",
  pay: "Pay {price}",
  payNote: "You will be sent to Fapshi, our payment provider, to confirm on your phone.",
  unknownPackage: "This package does not exist.",
  providerError: "The payment service is not answering. Try again in a few minutes.",

  returnPending: "Confirming your payment",
  returnPendingLead: "Approve the payment on your phone if you have not yet. This page updates on its own.",
  returnSuccess: "Payment received",
  returnSuccessLead: "{n} credit(s) added. Your balance: {balance} credit(s).",
  returnFailed: "The payment did not go through",
  returnFailedLead: "Nothing was charged. You can try again.",
  returnSlow: "Confirmation is taking longer than usual. Your credits will arrive as soon as Fapshi confirms; you can close this page.",
  findTeacher: "Find a teacher",
  tryAgain: "Try again",
  buyMore: "Buy more lessons",
  missingPayment: "Payment not found.",

  tooMany: "Too many attempts. Wait a minute.",
  network: "Cannot connect. Check your network.",
  generic: "Something went wrong. Try again.",
};

/** `p("perLesson", { price: "6 000 FCFA" })` */
export function usePassT() {
  const { locale } = useI18n();
  const dict = locale === "en" ? en : fr;
  return (key: keyof PassStrings, vars?: Record<string, string | number>) =>
    Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), dict[key]);
}
