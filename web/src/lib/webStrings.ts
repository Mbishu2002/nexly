/* Copy that only the website needs (menus, the Pass shop). Everything the
 * app also shows comes from the shared dictionaries in lib/i18n. */

import { useI18n } from "./i18n";

const fr = {
  skip: "Aller au contenu",
  menu: "Menu",
  buyCredits: "Acheter des crédits",
  credits: "crédits Pass",
  teacherSpace: "Espace enseignant",
  learnerSpace: "Espace apprenant",
  settings: "Paramètres",
  help: "Aide",
  signOut: "Se déconnecter",
  notFound: "Cette page n'existe pas.",
  home: "Retour à l'accueil",
  crashed: "Cette page a rencontré un problème.",
  authArtTitle: "Apprenez les langues du Cameroun avec des enseignants vérifiés.",
  authArtLead: "Cours en direct, cours enregistrés et exercices de prononciation, sur le web et dans l'app.",
  classroomWebTitle: "Le cours en direct s'ouvre dans l'app",
  classroomWebBody: "La vidéo en direct passe par l'app Nexly pour l'instant. Ouvrez-la sur votre téléphone pour rejoindre ; vos notes, le vocabulaire et le compte rendu restent ici.",
  openSummary: "Voir le compte rendu",
  verified: "Vérifié",
  send: "Envoyer",
  microphone: "Micro",
  camera: "Caméra",
  switchCamera: "Changer de caméra",
  elapsed: "Durée écoulée",
  teacherTag: "Enseignant",
  language: "Langue",
  rating: "Note moyenne",
  pickConversation: "Choisissez une conversation",
  pickConversationHint: "Vos échanges avec vos enseignants s'affichent ici.",
  getPass: "Obtenir un Pass",
  purchases: "Historique des achats",
};

type Keys = keyof typeof fr;
const en: Record<Keys, string> = {
  skip: "Skip to content",
  menu: "Menu",
  buyCredits: "Buy credits",
  credits: "Pass credits",
  teacherSpace: "Teacher space",
  learnerSpace: "Learner space",
  settings: "Settings",
  help: "Help",
  signOut: "Sign out",
  notFound: "This page doesn't exist.",
  home: "Back home",
  crashed: "This page ran into a problem.",
  authArtTitle: "Learn Cameroon's languages with verified teachers.",
  authArtLead: "Live lessons, recorded courses and pronunciation drills, on the web and in the app.",
  classroomWebTitle: "Live lessons open in the app",
  classroomWebBody: "Live video runs through the Nexly app for now. Open it on your phone to join; your notes, the vocabulary and the summary stay here.",
  openSummary: "See the summary",
  verified: "Verified",
  send: "Send",
  microphone: "Microphone",
  camera: "Camera",
  switchCamera: "Switch camera",
  elapsed: "Elapsed",
  teacherTag: "Teacher",
  language: "Language",
  rating: "Average rating",
  pickConversation: "Pick a conversation",
  pickConversationHint: "Your messages with your teachers show up here.",
  getPass: "Get a Pass",
  purchases: "Purchase history",
};

export function useWebT() {
  const { locale } = useI18n();
  return (key: Keys) => (locale === "en" ? en : fr)[key];
}
