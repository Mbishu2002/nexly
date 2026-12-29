/* What the user reads when a request fails, in their language. Shared by the
 * app and the web.
 *
 * The API answers with a short English reason. Those worth telling the user
 * apart are listed here; anything else falls back to a message for its
 * status, so server or vendor wording never reaches the screen.
 * backend/tests/test_copy_truth.py checks these keys against the server. */

import type { Locale } from "./api/types";

type Copy = Record<Locale, string>;

export const REASONS: Record<string, Copy> = {
  "No Pass credits remaining": { fr: "Il ne vous reste plus de crédit sur votre Pass.", en: "You have no Pass credits left." },
  "That slot is no longer available": { fr: "Ce créneau vient d'être pris. Choisissez-en un autre.", en: "That time has just been taken. Pick another one." },
  "That slot is in the past": { fr: "Ce créneau est déjà passé.", en: "That time has already passed." },
  "Slots must be in the future": { fr: "Choisissez une heure à venir.", en: "Pick a time that is still to come." },
  "This slot is already booked": { fr: "Ce créneau est déjà réservé.", en: "This time is already booked." },
  "You cannot book this teacher": { fr: "Vous ne pouvez pas réserver avec cet enseignant.", en: "You can't book this teacher." },
  "You cannot book your own lessons": { fr: "Vous ne pouvez pas réserver vos propres cours.", en: "You can't book your own lessons." },
  "This lesson can no longer be cancelled": { fr: "Cette leçon ne peut plus être annulée.", en: "This lesson can no longer be cancelled." },
  "This lesson can no longer be moved": { fr: "Cette leçon ne peut plus être déplacée.", en: "This lesson can no longer be moved." },
  "This lesson has already started": { fr: "Cette leçon a déjà commencé.", en: "This lesson has already started." },
  "Leave a group session instead": { fr: "Quittez cette séance depuis les sessions de groupe.", en: "Leave this session from the group sessions page." },
  "This session is full": { fr: "Cette séance est complète.", en: "This session is full." },
  "This session is not open": { fr: "Cette séance n'est pas ouverte aux inscriptions.", en: "This session isn't open for sign-ups." },
  "You are already on this session": { fr: "Vous êtes déjà inscrit à cette séance.", en: "You have already joined this session." },
  "You are not on this session": { fr: "Vous n'êtes pas inscrit à cette séance.", en: "You haven't joined this session." },
  "You cannot join your own session": { fr: "Vous animez cette séance : inutile de vous y inscrire.", en: "You teach this session, so there is no need to join it." },
  "You cannot join this session": { fr: "Vous ne pouvez pas rejoindre cette séance.", en: "You can't join this session." },
  "That session has already started": { fr: "Cette séance a déjà commencé.", en: "This session has already started." },
  "The classroom is not open yet": { fr: "La classe ouvre 10 minutes avant le cours.", en: "The classroom opens 10 minutes before the lesson." },
  "The teacher has not confirmed this session yet": { fr: "L'enseignant n'a pas encore confirmé cette leçon.", en: "The teacher hasn't confirmed this lesson yet." },
  "This session has ended": { fr: "Cette leçon est terminée.", en: "This lesson has ended." },
  "Session was cancelled": { fr: "Cette leçon a été annulée.", en: "This lesson was cancelled." },
  "Not a participant in this session": { fr: "Vous ne participez pas à cette leçon.", en: "You aren't part of this lesson." },
  "You can review a session once it has taken place": { fr: "Vous pourrez laisser un avis une fois la leçon terminée.", en: "You can leave a review once the lesson has taken place." },
  "This session has already been reviewed": { fr: "Vous avez déjà laissé un avis pour cette leçon.", en: "You have already reviewed this lesson." },
  "Only the learner can review a session": { fr: "Seul l'apprenant peut laisser un avis.", en: "Only the learner can leave a review." },
  "This request was already answered": { fr: "Vous avez déjà répondu à cette demande.", en: "You have already answered this request." },
  "This request has expired": { fr: "Cette demande a expiré.", en: "This request has expired." },
  "Messaging is blocked": { fr: "Vous ne pouvez plus échanger de messages avec cette personne.", en: "You can't exchange messages with this person." },
  "You cannot message yourself": { fr: "Vous ne pouvez pas vous écrire à vous-même.", en: "You can't message yourself." },
  "Message withheld for review": { fr: "Ce message n'a pas été envoyé : il ne respecte pas les règles de Nexly.", en: "This message wasn't sent: it goes against Nexly's rules." },
  "This link has expired": { fr: "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.", en: "This link has expired or was already used. Ask for a new one." },
  "Wrong current password": { fr: "Le mot de passe actuel est incorrect.", en: "Your current password is incorrect." },
  "Use the link sent by email": { fr: "Ce compte n'a pas encore de mot de passe. Demandez un lien par e-mail.", en: "This account has no password yet. Ask for a link by email." },
  "Finish every step before sending": { fr: "Terminez chaque étape avant d'envoyer votre candidature.", en: "Finish every step before sending your application." },
  "You already teach at that time": { fr: "Vous avez déjà un cours à cette heure.", en: "You already teach at that time." },
  "Your profile is not live yet": { fr: "Votre profil n'est pas encore en ligne.", en: "Your profile isn't live yet." },
  "This session can no longer be cancelled": { fr: "Cette séance ne peut plus être annulée.", en: "This session can no longer be cancelled." },
  "Add a lesson before publishing": { fr: "Ajoutez une leçon avant de publier.", en: "Add a lesson before publishing." },
  "Add a video before publishing": { fr: "Ajoutez au moins une vidéo avant de publier.", en: "Add at least one video before publishing." },
  "The trial can only be bought once": { fr: "La séance d'essai ne s'achète qu'une fois.", en: "The trial can only be bought once." },
  "Invalid credentials": { fr: "E-mail ou mot de passe incorrect.", en: "Incorrect email or password." },
  "Email already registered": { fr: "Un compte existe déjà avec cet e-mail. Connectez-vous.", en: "An account already uses this email. Sign in instead." },
  "Message is empty": { fr: "Écrivez un message avant d'envoyer.", en: "Write a message before sending." },
  "File is too large": { fr: "Ce fichier est trop volumineux.", en: "This file is too large." },
  "Attachment upload is not finished": { fr: "Le fichier n'a pas fini d'être envoyé. Réessayez.", en: "The file hasn't finished uploading. Please try again." },
  "Upload is not finished": { fr: "Le fichier n'a pas fini d'être envoyé. Réessayez.", en: "The file hasn't finished uploading. Please try again." },
  "Enrol in the course first": { fr: "Commencez d'abord ce cours.", en: "Start this course first." },
  "This course already has a quiz": { fr: "Ce cours a déjà un quiz.", en: "This course already has a quiz." },
  "Application is already under review": { fr: "Votre candidature est déjà en cours d'examen.", en: "Your application is already being reviewed." },
  "Amount exceeds available balance": { fr: "Montant supérieur au solde disponible.", en: "That is more than your available balance." },
  "This number is already added": { fr: "Ce numéro est déjà enregistré.", en: "This number is already added." },
  "Remove an account before adding another": { fr: "Supprimez un compte avant d'en ajouter un autre.", en: "Remove an account before adding another." },
  "Enter a Cameroonian mobile number, e.g. 6 71 23 45 67": { fr: "Entrez un numéro mobile camerounais, par ex. 6 71 23 45 67.", en: "Enter a Cameroonian mobile number, e.g. 6 71 23 45 67." },
};

const OFFLINE: Copy = { fr: "Vous semblez hors ligne. Vérifiez votre connexion et réessayez.", en: "You seem to be offline. Check your connection and try again." };
const MISSING: Copy = { fr: "Cet élément n'existe pas ou n'est plus disponible.", en: "This doesn't exist or is no longer available." };
const UNKNOWN: Copy = { fr: "Une erreur est survenue. Réessayez.", en: "Something went wrong. Please try again." };
const BY_STATUS: Record<number, Copy> = {
  401: { fr: "Votre session a expiré. Reconnectez-vous.", en: "Your session has expired. Please sign in again." },
  403: { fr: "Vous n'avez pas accès à cette action.", en: "You don't have access to this." },
  404: MISSING,
  409: { fr: "Cette action n'est plus possible. Actualisez la page.", en: "This is no longer possible. Refresh and try again." },
  413: { fr: "Ce fichier est trop volumineux.", en: "This file is too large." },
  422: { fr: "Vérifiez les informations saisies.", en: "Check the details you entered." },
  429: { fr: "Trop de tentatives. Patientez un instant.", en: "Too many attempts. Wait a moment and try again." },
};

export type ErrorKind = "missing" | "offline" | "failed";

function statusOf(e: unknown): number | undefined {
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

export function errorKind(e: unknown): ErrorKind {
  if (statusOf(e) === 404) return "missing";
  // fetch rejects with a TypeError when the server can't be reached.
  if (e instanceof TypeError) return "offline";
  return "failed";
}

export function errorText(e: unknown, locale: Locale): string {
  const reason = e instanceof Error ? REASONS[e.message] : undefined;
  if (reason) return reason[locale];
  if (errorKind(e) === "offline") return OFFLINE[locale];
  return (BY_STATUS[statusOf(e) ?? 0] ?? UNKNOWN)[locale];
}
