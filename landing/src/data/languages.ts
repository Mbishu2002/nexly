/* The languages Nexly teaches: Cameroonian languages, then international
 * languages for studying, working or settling abroad, and exams. The international list will grow:
 * add an entry here and its page is built. Names, regions and blurbs are kept in step
 * with backend/app/catalog.py (LANGUAGES), which is what the app shows. */

import type { Locale } from "../i18n";

type Pair = Record<Locale, string>;

export type Language = {
  slug: string;
  /** heritage: a Cameroonian language. international: French, English, German. */
  kind: "heritage" | "international";
  name: Pair;
  region: Pair;
  blurb: Pair;
  /** Who tends to come to this language: shown on its own page. */
  forWhom: Pair;
  /** International languages: the exams lessons can prepare for. */
  exams?: string;
  /** International languages: flags shown beside the name (public/flags). */
  flags?: string[];
};

export const LANGUAGES: Language[] = [
  {
    slug: "douala",
    kind: "heritage",
    name: { fr: "Douala", en: "Douala" },
    region: { fr: "Sawa / Littoral", en: "Sawa / Littoral" },
    blurb: {
      fr: "Idéal pour le commerce, la musique et les liens familiaux à Douala et dans la diaspora.",
      en: "Ideal for trade, music and family ties in Douala and the diaspora.",
    },
    forWhom: {
      fr: "Pour les familles sawa de la diaspora, celles et ceux qui veulent suivre les paroles du makossa, et toute personne qui travaille sur la côte.",
      en: "For Sawa families abroad, anyone who wants to follow the lyrics of makossa, and people who work on the coast.",
    },
  },
  {
    slug: "ewondo",
    kind: "heritage",
    name: { fr: "Ewondo", en: "Ewondo" },
    region: { fr: "Fang-Beti / Centre", en: "Fang-Beti / Centre" },
    blurb: {
      fr: "Parlé à Yaoundé et dans la région du Centre. Langue historique des échanges entre communautés.",
      en: "Spoken in Yaoundé and the Centre region. Historically the language of cross-community trade.",
    },
    forWhom: {
      fr: "Pour les enfants et petits-enfants de familles du Centre, et pour celles et ceux qui s'installent à Yaoundé.",
      en: "For children and grandchildren of families from the Centre, and for people settling in Yaoundé.",
    },
  },
  {
    slug: "medumba",
    kind: "heritage",
    name: { fr: "Bamiléké / Medumba", en: "Bamileke / Medumba" },
    region: { fr: "Ouest", en: "West" },
    blurb: {
      fr: "Traditions royales, chefferies de l'Ouest et parlers transmis de génération en génération.",
      en: "Royal traditions, the western chiefdoms, and speech passed down through generations.",
    },
    forWhom: {
      fr: "Pour préparer une cérémonie au village, comprendre les anciens et garder la langue vivante chez soi.",
      en: "For preparing a ceremony in the village, understanding the elders and keeping the language alive at home.",
    },
  },
  {
    slug: "bassa",
    kind: "heritage",
    name: { fr: "Bassa", en: "Bassa" },
    region: { fr: "Littoral et Centre", en: "Littoral & Centre" },
    blurb: {
      fr: "Une histoire culturelle profonde, des proverbes anciens et des liens communautaires forts.",
      en: "Deep cultural history, ancestral proverbs and strong community ties.",
    },
    forWhom: {
      fr: "Pour renouer avec une famille bassa, comprendre les proverbes et parler avec les aînés.",
      en: "For reconnecting with a Bassa family, understanding proverbs and talking with elders.",
    },
  },
  {
    slug: "camfranglais",
    kind: "heritage",
    name: { fr: "Camfranglais", en: "Camfranglais" },
    region: { fr: "Urbain", en: "Urban" },
    blurb: {
      fr: "Pratique informelle, humour et immersion dans la culture pop des villes camerounaises.",
      en: "Informal practice, humour and immersion in Cameroonian urban pop culture.",
    },
    forWhom: {
      fr: "Pour suivre une conversation à Douala ou Yaoundé, comprendre le rap camerounais et ne plus rater les blagues.",
      en: "For keeping up with a conversation in Douala or Yaoundé, understanding Cameroonian rap and getting the jokes.",
    },
  },
  {
    slug: "francais",
    kind: "international",
    name: { fr: "Français", en: "French" },
    region: { fr: "Études, travail, examens", en: "Study, work, exams" },
    blurb: {
      fr: "Pour étudier, travailler ou s'installer dans un pays francophone, et préparer le DELF, le DALF ou le TCF.",
      en: "For studying, working or settling in a French-speaking country, and preparing for the DELF, DALF or TCF.",
    },
    forWhom: {
      fr: "Pour un poste ou une mutation dans un pays francophone, une procédure d'immigration qui demande le TCF, ou une admission à l'université.",
      en: "For a job or a transfer in a French-speaking country, an immigration process that asks for the TCF, or a university place.",
    },
    exams: "DELF, DALF, TCF",
    flags: ["fr", "ca"],
  },
  {
    slug: "anglais",
    kind: "international",
    name: { fr: "Anglais", en: "English" },
    region: { fr: "Études, travail, examens", en: "Study, work, exams" },
    blurb: {
      fr: "Pour étudier, travailler ou s'installer à l'étranger, et préparer l'IELTS, le TOEFL ou les examens Cambridge.",
      en: "For studying, working or settling abroad, and preparing for IELTS, TOEFL or Cambridge exams.",
    },
    forWhom: {
      fr: "Pour un emploi à l'étranger, le travail avec des équipes anglophones, un visa de travail ou d'études, ou une université anglophone.",
      en: "For a job abroad, working with English-speaking teams, a work or student visa, or an English-speaking university.",
    },
    exams: "IELTS, TOEFL, Cambridge",
    flags: ["gb"],
  },
  {
    slug: "allemand",
    kind: "international",
    name: { fr: "Allemand", en: "German" },
    region: { fr: "Études, travail, examens", en: "Study, work, exams" },
    blurb: {
      fr: "Pour étudier, travailler ou s'installer en Allemagne, et préparer le Goethe-Zertifikat ou le TestDaF.",
      en: "For studying, working or settling in Germany, and preparing for the Goethe-Zertifikat or TestDaF.",
    },
    forWhom: {
      fr: "Pour un emploi ou une formation professionnelle en Allemagne, un visa qui demande un niveau certifié, ou une université allemande.",
      en: "For a job or vocational training in Germany, a visa that asks for a certified level, or a German university.",
    },
    exams: "Goethe-Zertifikat, TestDaF",
    flags: ["de"],
  },
];

export const HERITAGE = LANGUAGES.filter((l) => l.kind === "heritage");

export function bySlug(slug: string): Language | undefined {
  return LANGUAGES.find((l) => l.slug === slug);
}
