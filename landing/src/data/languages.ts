/* The languages Nexly teaches. Names, regions and blurbs are kept in step
 * with backend/app/catalog.py (LANGUAGES), which is what the app shows. */

import type { Locale } from "../i18n";

type Pair = Record<Locale, string>;

export type Language = {
  slug: string;
  name: Pair;
  region: Pair;
  blurb: Pair;
  /** Who tends to come to this language: shown on its own page. */
  forWhom: Pair;
};

export const LANGUAGES: Language[] = [
  {
    slug: "douala",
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
];

export function bySlug(slug: string): Language | undefined {
  return LANGUAGES.find((l) => l.slug === slug);
}
