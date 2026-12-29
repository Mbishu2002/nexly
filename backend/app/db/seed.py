"""Development seed: the content every screen of the app renders.

This is the single source of demo data. The Expo app has no mock adapter or
fixtures: it always talks to this API, so a fresh database needs this seed
before the app shows anything.

    python -m app.db.seed          # idempotent: safe to re-run
    python -m app.db.seed --reset  # drop everything first

Dates count from the moment it runs. Re-seed shortly before a demo:
`lesson-today` can only be joined for about an hour afterwards.

Never run this against production: it creates accounts with known passwords.
"""

from __future__ import annotations

import sys
import uuid
from datetime import UTC, datetime, time, timedelta
from functools import lru_cache

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.seed_content import MORE_COURSES, OWN_REVIEWS, REVIEWS, TEXT_QUIZZES
from app.db.session import Base, SessionLocal, engine
from app.models import (
    AdminAction,
    AvailabilitySlot,
    Block,
    ChatMessage,
    Course,
    CourseLesson,
    CourseProgress,
    FavoriteTeacher,
    LearnerNote,
    LedgerEntry,
    Lesson,
    LessonBoard,
    LessonNote,
    LessonParticipant,
    MediaAsset,
    ModerationFlag,
    Notification,
    Payment,
    Payout,
    PayoutAccount,
    Quiz,
    QuizAttempt,
    Report,
    Review,
    SessionReview,
    Teacher,
    TeacherApplication,
    Thread,
    User,
)
from app.services import events
from app.services.payouts import encrypt_number
from app.services.pricing import PACKAGES, TRIAL, earning, group_seat_gross, lesson_gross

DEV_PASSWORD = "nexly-dev-password"

UNSPLASH = "https://images.unsplash.com/photo-{}?auto=format&fit=crop&crop=faces&w=256&h=256&q=80"
PORTRAITS = {
    "henriette-mbassi": UNSPLASH.format("1573496799515-eebbb63814f2"),
    "marc-aurel-tchouente": UNSPLASH.format("1614023342667-6f060e9d1e04"),
    "nadine-bella": UNSPLASH.format("1573497019418-b400bb3ab074"),
    "estelle-ngo-biyong": UNSPLASH.format("1531123897727-8f129e1688ce"),
    "kevin-tabi": UNSPLASH.format("1507152832244-10d45c7eda57"),
    "brice-fotso": UNSPLASH.format("1522529599102-193c0d76b5b6"),
    "samuel-nlend": UNSPLASH.format("1531384441138-2736e62e0919"),
    "boris-ngassa": UNSPLASH.format("1506277886164-e25aa3f4ef7f"),
    "grace-enow": UNSPLASH.format("1589156280159-27698a70f29e"),
}

# Small clips and files made for the demo, served by the website itself
# (web/public/demo), so they open without object storage.
DEMO = f"{settings.web_base_url.rstrip('/')}/demo"


def _skill(fr: str, en: str, level_fr: str, level_en: str) -> dict:
    return {"label_fr": fr, "label_en": en, "level_fr": level_fr, "level_en": level_en}


# --------------------------------------------------------------------------
# People
# --------------------------------------------------------------------------

TEACHERS: list[dict] = [
    {
        "slug": "henriette-mbassi",
        "email": "henriette@nexly.dev",
        "name": "Dr. Henriette Mbassi",
        "city": "Yaoundé",
        "headline": ("Spécialiste en linguistique Douala & Ewondo",
                     "Specialist in Douala & Ewondo linguistics"),
        "credential": ("Univ. de Yaoundé I • Linguistique bantoue",
                       "Univ. of Yaoundé I • Bantu linguistics"),
        "badge": ("Locutrice native", "Native speaker"),
        "badge_icon": "graphic-eq",
        "rate": 6500,
        "languages": ["douala", "ewondo"],
        "skills": [
            _skill("Français", "French", "Natif", "Native"),
            _skill("Douala", "Douala", "Natif", "Native"),
            _skill("Ewondo", "Ewondo", "Courant", "Fluent"),
            _skill("Anglais", "English", "C1", "C1"),
        ],
        "tags": (["Patrimoine", "Linguistique", "Préparation d'examen"],
                 ["Heritage", "Linguistics", "Exam prep"]),
    },
    {
        "slug": "marc-aurel-tchouente",
        "email": "marc@nexly.dev",
        "name": "Marc Aurel Tchouente",
        "city": "Douala",
        "headline": ("Français conversationnel & anglais des affaires",
                     "Conversational French & business English"),
        "credential": ("ESSEC Douala • Communication", "ESSEC Douala • Communication"),
        "badge": ("Douala, Littoral", "Douala, Littoral"),
        "badge_icon": "videocam",
        "rate": 5000,
        "languages": ["camfranglais"],
        "skills": [
            _skill("Français", "French", "Natif", "Native"),
            _skill("Anglais", "English", "C2 affaires", "C2 business"),
            _skill("Camfranglais", "Camfranglais", "Natif", "Native"),
        ],
        "tags": (["Entretiens d'embauche", "Affaires", "Camfranglais"],
                 ["Job interviews", "Business", "Camfranglais"]),
    },
    {
        "slug": "nadine-bella",
        "email": "nadine@nexly.dev",
        "name": "Nadine Bella",
        "city": "Bafoussam",
        "headline": ("Ewondo patrimonial & culture camerounaise",
                     "Heritage Ewondo & Cameroonian culture"),
        "credential": ("Conteuse • Patrimoine oral",
                       "Storyteller • Oral heritage"),
        "badge": ("Maîtresse d'Ewondo", "Ewondo master"),
        "badge_icon": "celebration",
        "rate": 4500,
        "languages": ["ewondo", "medumba"],
        "skills": [
            _skill("Ewondo", "Ewondo", "Natif", "Native"),
            _skill("Français", "French", "Natif", "Native"),
        ],
        "tags": (["Idéal débutants", "Immersion culturelle", "Contes & proverbes Ewondo"],
                 ["Beginner friendly", "Cultural immersion", "Ewondo tales & proverbs"]),
    },
    # International languages (catalog.INTERNATIONAL_SLUGS).
    {
        "slug": "estelle-ngo-biyong",
        "email": "estelle@nexly.dev",
        "name": "Estelle Ngo Biyong",
        "city": "Yaoundé",
        "headline": ("Préparation DELF, DALF et TCF Canada",
                     "DELF, DALF and TCF Canada preparation"),
        "credential": ("Examinatrice-correctrice DELF-DALF habilitée",
                       "Certified DELF-DALF examiner"),
        "badge": ("Prép. examen", "Exam prep"),
        "badge_icon": "workspace-premium",
        "rate": 6000,
        "languages": ["francais", "anglais"],
        "skills": [
            _skill("Français", "French", "Natif", "Native"),
            _skill("Anglais", "English", "C1", "C1"),
            _skill("Bassa", "Bassa", "Courant", "Fluent"),
        ],
        "tags": (["TCF Canada", "DELF B2", "Immigration"],
                 ["TCF Canada", "DELF B2", "Immigration"]),
    },
    {
        "slug": "kevin-tabi",
        "email": "kevin@nexly.dev",
        "name": "Kevin Tabi",
        "city": "Buea",
        "headline": ("IELTS, TOEFL et anglais professionnel",
                     "IELTS, TOEFL and professional English"),
        "credential": ("Univ. de Buea • Anglais & linguistique",
                       "Univ. of Buea • English & linguistics"),
        "badge": ("Anglophone natif", "Native English speaker"),
        "badge_icon": "record-voice-over",
        "rate": 5500,
        "languages": ["anglais", "francais"],
        "skills": [
            _skill("Anglais", "English", "Natif", "Native"),
            _skill("Français", "French", "C1", "C1"),
        ],
        "tags": (["IELTS 7+", "Entretiens", "Études à l'étranger"],
                 ["IELTS 7+", "Interviews", "Study abroad"]),
    },
    {
        "slug": "brice-fotso",
        "email": "brice@nexly.dev",
        "name": "Brice Fotso",
        "city": "Douala",
        "headline": ("Allemand A1 à B2 pour études et Ausbildung",
                     "German A1 to B2 for university and Ausbildung"),
        "credential": ("Diplômé de l'Univ. de Dschang • Séjour de 6 ans à Leipzig",
                       "Univ. of Dschang graduate • 6 years in Leipzig"),
        "badge": ("Goethe B2–C1", "Goethe B2–C1"),
        "badge_icon": "school",
        "rate": 6000,
        "languages": ["allemand"],
        "skills": [
            _skill("Allemand", "German", "C1", "C1"),
            _skill("Français", "French", "Natif", "Native"),
            _skill("Medumba", "Medumba", "Natif", "Native"),
        ],
        "tags": (["Goethe-Zertifikat", "Ausbildung", "Visa"],
                 ["Goethe-Zertifikat", "Ausbildung", "Visa"]),
    },
    {
        "slug": "samuel-nlend",
        "email": "samuel@nexly.dev",
        "name": "Samuel Nlend",
        "city": "Édéa",
        "headline": ("Bassa du quotidien & récits de famille",
                     "Everyday Bassa & family stories"),
        "credential": ("Instituteur retraité • Édéa", "Retired schoolteacher • Édéa"),
        "badge": ("Locuteur natif", "Native speaker"),
        "badge_icon": "history-edu",
        "rate": 4500,
        "languages": ["bassa"],
        "skills": [
            _skill("Bassa", "Bassa", "Natif", "Native"),
            _skill("Français", "French", "Natif", "Native"),
        ],
        "tags": (["Idéal débutants", "Proverbes", "Histoire familiale"],
                 ["Beginner friendly", "Proverbs", "Family history"]),
    },
    {
        "slug": "boris-ngassa",
        "email": "boris@nexly.dev",
        "name": "Boris Ngassa",
        "city": "Bangangté",
        "headline": ("Medumba pour la famille et les cérémonies",
                     "Medumba for family life and ceremonies"),
        "credential": ("Animateur radio en Medumba", "Medumba radio host"),
        "badge": ("Ouest", "West"),
        "badge_icon": "diversity-3",
        "rate": 5000,
        "languages": ["medumba"],
        "skills": [
            _skill("Medumba", "Medumba", "Natif", "Native"),
            _skill("Français", "French", "Natif", "Native"),
            _skill("Anglais", "English", "B2", "B2"),
        ],
        "tags": (["Cérémonies", "Chefferie", "Prononciation"],
                 ["Ceremonies", "Chiefdom", "Pronunciation"]),
    },
    {
        "slug": "grace-enow",
        "email": "grace@nexly.dev",
        "name": "Grace Enow",
        "city": "Limbe",
        "headline": ("Anglais courant, enfants et adolescents bienvenus",
                     "Everyday English, children and teenagers welcome"),
        "credential": ("CELTA • Limbe", "CELTA • Limbe"),
        "badge": ("Anglophone native", "Native English speaker"),
        "badge_icon": "record-voice-over",
        "rate": 5000,
        "languages": ["anglais"],
        "skills": [
            _skill("Anglais", "English", "Natif", "Native"),
            _skill("Français", "French", "B2", "B2"),
        ],
        "tags": (["Conversation", "Cambridge First", "Adolescents"],
                 ["Conversation", "Cambridge First", "Teenagers"]),
    },
]

BIOS: dict[str, tuple[str, str]] = {
    "henriette-mbassi": (
        "J'enseigne le Douala et l'Ewondo depuis quinze ans, à l'université et en famille. "
        "Mes leçons partent de situations réelles : appeler une grand-mère, saluer un aîné, "
        "négocier au marché. On travaille les tons dès la première séance, à l'oreille.",
        "I have taught Douala and Ewondo for fifteen years, at university and with families. "
        "My lessons start from real situations: calling a grandmother, greeting an elder, "
        "bargaining at the market. We work on tones from the first lesson, by ear."),
    "marc-aurel-tchouente": (
        "Je prépare aux entretiens et aux réunions en français et en anglais, et je fais "
        "découvrir le Camfranglais tel qu'il se parle à Douala. Beaucoup de jeux de rôle, peu de grammaire.",
        "I prepare people for interviews and meetings in French and English, and share "
        "Camfranglais as it is spoken in Douala. Plenty of role play, very little grammar."),
    "nadine-bella": (
        "Conteuse, je transmets l'Ewondo par les histoires que ma mère me racontait. "
        "On écoute, on répète, puis vous racontez à votre tour. Parfait pour commencer.",
        "I am a storyteller and I pass on Ewondo through the tales my mother told me. "
        "You listen, you repeat, then you tell the story yourself. A gentle way to begin."),
    "estelle-ngo-biyong": (
        "Examinatrice DELF et DALF, je connais les attentes du jury. Chaque séance suit le "
        "format de l'examen, avec une correction écrite après chaque production.",
        "As a DELF and DALF examiner I know what the jury expects. Every lesson follows the "
        "exam format, with written corrections after each exercise."),
    "kevin-tabi": (
        "J'aide à atteindre la note visée à l'IELTS et au TOEFL, avec un plan de travail "
        "clair et des examens blancs chronométrés.",
        "I help you reach your target IELTS or TOEFL score, with a clear study plan and "
        "timed mock exams."),
    "brice-fotso": (
        "J'ai vécu six ans à Leipzig. Je prépare au Goethe-Zertifikat et aux démarches "
        "d'une Ausbildung : candidature, entretien, vie quotidienne.",
        "I lived in Leipzig for six years. I prepare you for the Goethe-Zertifikat and for "
        "an Ausbildung: the application, the interview and daily life."),
    "samuel-nlend": (
        "J'ai enseigné trente ans à l'école primaire d'Édéa. J'apprends le Bassa comme on "
        "l'apprend à la maison : en nommant les choses, en racontant, en riant des erreurs.",
        "I taught for thirty years at a primary school in Édéa. I teach Bassa the way it is "
        "learned at home: naming things, telling stories, laughing at mistakes."),
    "boris-ngassa": (
        "J'anime une émission en Medumba à Bangangté. Je vous aide à parler avec vos parents "
        "et à prendre la parole lors d'une cérémonie, avec les mots justes.",
        "I host a radio show in Medumba in Bangangté. I help you talk with your parents and "
        "speak at a ceremony, with the right words."),
    "grace-enow": (
        "Je fais parler dès la première leçon, même les plus timides. On choisit un sujet, on "
        "discute, et je corrige à la fin pour ne jamais vous couper.",
        "I get everyone talking from the first lesson, even the shy ones. We pick a topic, we "
        "talk, and I correct at the end so I never cut you off."),
}


# Henriette's roster beyond the main dev learner. `kind` drives which lesson
# history is generated, and therefore which roster status the API derives.
ROSTER: list[dict] = [
    {
        "id": "u-alain", "email": "alain@nexly.dev", "name": "Alain Nguemo",
        "level": "A2", "kind": "active",
        "note": ("« Excellente prononciation des tons montants. Travailler les "
                 "voyelles nasales lors du cours d'aujourd'hui. »"),
        "note_kind": "text",
    },
    {
        "id": "u-valerie", "email": "valerie@nexly.dev", "name": "Valérie Essomba",
        "level": "B1", "kind": "pending",
        "note": "Devoir audio reçu", "note_kind": "audio",
        "attachment": {"label": "Exercice_Contes_Ewondo_v1.m4a", "duration": "1:42"},
    },
    {
        "id": "u-marcelle", "email": "marcelle@nexly.dev", "name": "Marcelle Kuate",
        "level": "A1", "kind": "new",
        "note": "Objectif : cérémonie de mariage traditionnel en décembre.",
        "note_kind": "goal",
    },
    {
        "id": "u-christian", "email": "christian@nexly.dev", "name": "Christian Dipoko",
        "level": "A0", "kind": "inactive",
        "note": "Rappel automatique envoyé par la plateforme. Aucune action requise.",
        "note_kind": "info",
    },
]


# The main dev learner's history: teacher, days ago, topic, objective, note.
PAST_LESSONS: list[tuple] = [
    ("nadine-bella", 6, ("Ewondo: se présenter", "Ewondo: introducing yourself"),
     ("Dire son nom, son village et sa famille", "Say your name, village and family"),
     ("Pense à ralentir sur les voyelles longues.", "Remember to slow down on long vowels.")),
    ("henriette-mbassi", 11, ("Douala: la famille proche", "Douala: close family"),
     ("Nommer ses parents, frères et sœurs", "Name your parents, brothers and sisters"),
     ("Les tons sont presque tous justes, bravo.", "Nearly every tone was right, well done.")),
    ("marc-aurel-tchouente", 13, ("Camfranglais: au carrefour", "Camfranglais: at the crossroads"),
     ("Comprendre une conversation de quartier", "Follow a neighbourhood conversation"),
     ("Écoute l'extrait deux fois sans lire.", "Listen to the clip twice without reading.")),
    ("henriette-mbassi", 18, ("Douala: au marché", "Douala: at the market"),
     ("Demander un prix et le négocier", "Ask a price and bargain"),
     ("Prochaine étape : les nombres jusqu'à cent.", "Next step: numbers up to a hundred.")),
    ("nadine-bella", 23, ("Ewondo: le conte de la tortue", "Ewondo: the tale of the tortoise"),
     ("Raconter un conte court", "Tell a short tale"),
     ("Très belle lecture à voix haute.", "Lovely reading aloud.")),
    ("henriette-mbassi", 27, ("Douala: les tons hauts et bas", "Douala: high and low tones"),
     ("Entendre et reproduire les deux tons", "Hear and repeat both tones"),
     ("Dix minutes d'écoute par jour suffisent.", "Ten minutes of listening a day is enough.")),
    ("kevin-tabi", 34, ("Anglais: se présenter en entretien", "English: introducing yourself at an interview"),
     ("Parler de soi pendant deux minutes", "Talk about yourself for two minutes"),
     ("Garde des phrases courtes.", "Keep your sentences short.")),
    ("henriette-mbassi", 41, ("Douala: salutations du matin", "Douala: morning greetings"),
     ("Saluer un aîné avec respect", "Greet an elder respectfully"),
     ("Une très bonne première leçon.", "A very good first lesson.")),
]


def _at(now: datetime, days: int, hour: int, minute: int = 0) -> datetime:
    """`hour`:`minute` in Cameroon (UTC+1, no summer time), `days` from today."""
    local = now + timedelta(hours=1)
    return local.replace(hour=hour, minute=minute, second=0, microsecond=0) + timedelta(
        days=days, hours=-1)


@lru_cache
def _password_hash() -> str:
    """Hashing is slow on purpose; every demo account shares one password."""
    return hash_password(DEV_PASSWORD)


def _user(db: Session, **fields) -> User:
    fields.setdefault("password_hash", _password_hash())
    fields.setdefault("timezone", "Africa/Douala")
    return db.merge(User(**fields))


def _teacher(db: Session, spec: dict) -> Teacher:
    user = _user(
        db,
        id=f"u-{spec['slug']}",
        email=spec["email"],
        name=spec["name"],
        is_teacher=True,
    )
    return db.merge(
        Teacher(
            id=spec["slug"],
            user_id=user.id,
            name=spec["name"],
            avatar_url=PORTRAITS.get(spec["slug"]),
            city=spec["city"],
            headline_fr=spec["headline"][0],
            headline_en=spec["headline"][1],
            bio_fr=BIOS[spec["slug"]][0],
            bio_en=BIOS[spec["slug"]][1],
            credential_fr=spec["credential"][0],
            credential_en=spec["credential"][1],
            badge_fr=spec["badge"][0],
            badge_en=spec["badge"][1],
            badge_icon=spec["badge_icon"],
            rate_xaf=spec["rate"],
            languages=spec["languages"],
            tags_fr=spec["tags"][0],
            tags_en=spec["tags"][1],
            skills=spec["skills"],
            is_verified=True,
            is_published=True,
        )
    )


def _lesson(db: Session, **fields) -> Lesson:
    fields.setdefault("duration_minutes", 50)
    fields.setdefault("status", "confirmed")
    return db.merge(Lesson(**fields))


# --------------------------------------------------------------------------
# Content
# --------------------------------------------------------------------------

COURSES: list[dict] = [
    {
        "id": "douala-foundations",
        "teacher": "henriette-mbassi",
        "language": "douala",
        "title": ("Les bases du Douala", "Douala foundations"),
        "description": (
            "Les sons, les tons et les phrases du quotidien pour tenir une première "
            "conversation en Douala.",
            "The sounds, tones and everyday phrases you need to hold a first "
            "conversation in Douala.",
        ),
        "level": "A1 → A2",
        "minutes": 15,
        "completed": 2,
        "lessons": [
            ("Salutations du matin", "Morning greetings", 15),
            ("Se présenter", "Introducing yourself", 15),
            ("Les tons hauts et bas", "High and low tones", 18),
            ("La famille proche", "Close family", 14),
            ("Compter jusqu'à dix", "Counting to ten", 12),
            ("Au marché", "At the market", 16),
        ],
    },
    {
        "id": "ewondo-proverbs",
        "language": "ewondo",
        "teacher": "nadine-bella",
        "title": ("Contes & proverbes Ewondo", "Ewondo tales & proverbs"),
        "description": (
            "Des contes et proverbes Ewondo racontés par des anciens, avec le "
            "vocabulaire expliqué.",
            "Ewondo tales and proverbs told by elders, with the vocabulary explained.",
        ),
        "level": "A2",
        "minutes": 12,
        "completed": 1,
        "lessons": [
            ("Le conte de la tortue", "The tale of the tortoise", 12),
            ("Proverbes de la sagesse", "Proverbs of wisdom", 12),
            ("Le village et ses voix", "The village and its voices", 11),
        ],
    },
    {
        "id": "camfranglais-street",
        "language": "camfranglais",
        "teacher": "marc-aurel-tchouente",
        "title": ("Camfranglais : rue & culture pop", "Camfranglais: street & pop culture"),
        "description": (
            "Le Camfranglais tel qu'on le parle à Douala : expressions, humour et "
            "culture pop.",
            "Camfranglais as it is spoken in Douala: expressions, humour and pop culture.",
        ),
        "level": "B1",
        "minutes": 8,
        "completed": 2,
        "lessons": [
            ("Les bases du mboa", "Mboa basics", 8),
            ("Au carrefour", "At the crossroads", 8),
        ],
    },
]

_SPEAKER = {
    "name": "Dr. Henriette Mbassi",
    "credential_fr": "Locutrice native • Douala Littoral",
    "credential_en": "Native speaker • Douala Littoral",
}
_TONE_HINT = {
    "high_fr": "Ton haut (High)", "high_en": "High tone",
    "low_fr": "Ton bas (Low)", "low_en": "Low tone",
}


def _opt(key, word, tone, meaning):
    return {"key": key, "word": word, "tone_fr": tone[0], "tone_en": tone[1],
            "meaning_fr": meaning[0], "meaning_en": meaning[1]}


def _question(qid, prompt, instruction, clip, options, correct, success, hint, fact):
    return {
        "id": qid,
        "prompt_fr": prompt[0], "prompt_en": prompt[1],
        "instruction_fr": instruction[0], "instruction_en": instruction[1],
        "speaker": _SPEAKER,
        "toneHint": _TONE_HINT,
        "clipLength": clip,
        "options": options,
        "correct": correct,
        "xp": 20,
        "successLabel_fr": success[0], "successLabel_en": success[1],
        "successHint_fr": hint[0], "successHint_en": hint[1],
        "fact": {"title_fr": fact[0][0], "title_en": fact[0][1],
                 "body_fr": fact[1][0], "body_en": fact[1][1]},
    }


QUIZ_QUESTIONS = [
    _question(
        "q1",
        ("Écoutez et identifiez la voyelle nasale", "Listen and identify the nasal vowel"),
        ("Repérez la nasalisation finale dans le radical nominal.",
         "Spot the final nasalisation in the noun stem."),
        "0:02",
        [
            _opt("A", "Muna", ("Ton plat", "Level tone"),
                 ("Signification : Enfant", "Meaning: Child")),
            _opt("B", "Munà", ("Ton descendant (Ò)", "Falling tone (Ò)"),
                 ("Signification : Petite quantité", "Meaning: Small amount")),
            _opt("C", "Múna", ("Ton haut (Ó)", "High tone (Ó)"),
                 ("Signification : À l'intérieur de", "Meaning: Inside of")),
        ],
        "A",
        ("Bien vu ! Ton plat confirmé", "Nice! Level tone confirmed"),
        ("La voyelle finale reste ouverte", "The final vowel stays open"),
        (("Le saviez-vous ? • Nasales Douala", "Did you know? • Douala nasals"),
         ("« Muna » (enfant) se distingue de « Múna » (à l'intérieur de) uniquement par la "
          "hauteur de la première syllabe. Le sens change entièrement.",
          "“Muna” (child) differs from “Múna” (inside of) only in the pitch of the first "
          "syllable. The meaning changes completely.")),
    ),
    _question(
        "q2",
        ("Écoutez et identifiez le ton initial", "Listen and identify the initial tone"),
        ("Distinguez l'attaque haute de l'attaque basse sur la première syllabe.",
         "Tell a high onset from a low onset on the first syllable."),
        "0:03",
        [
            _opt("A", "Ndòlo", ("Ton bas (Ò)", "Low tone (Ò)"),
                 ("Signification : Amour / affection", "Meaning: Love / affection")),
            _opt("B", "Ndólo", ("Ton haut (Ó)", "High tone (Ó)"),
                 ("Signification : Appel, convocation", "Meaning: A call, a summons")),
            _opt("C", "Ndolo", ("Ton plat", "Level tone"),
                 ("Signification : Forme non attestée", "Meaning: Not an attested form")),
        ],
        "A",
        ("Parfait ! Ton bas confirmé", "Perfect! Low tone confirmed"),
        ("Attaque descendante bien repérée", "Falling onset well spotted"),
        (("Le saviez-vous ? • Ndòlo", "Did you know? • Ndòlo"),
         ("« Ndòlo » (amour) est l'un des mots Douala les plus connus de la diaspora : on "
          "l'entend dans le makossa et les chants de mariage traditionnels du Littoral.",
          "“Ndòlo” (love) is one of the best-known Douala words in the diaspora; you hear "
          "it in makossa and in traditional Littoral wedding songs.")),
    ),
    _question(
        "q3",
        ("Écoutez et identifiez le ton mélodique", "Listen and identify the melodic tone"),
        ("Distinguez le ton haut (Ó) du ton bas (Ò) dans le radical nominal.",
         "Tell the high tone (Ó) from the low tone (Ò) in the noun stem."),
        "0:02",
        [
            _opt("A", "Mwélē", ("Ton haut (Ó)", "High tone (Ó)"),
                 ("Signification : Soleil / clarté du jour", "Meaning: Sun / daylight")),
            _opt("B", "Mwele", ("Ton plat", "Level tone"),
                 ("Signification : Brise légère / souffle", "Meaning: Light breeze / breath")),
            _opt("C", "Mwèlè", ("Ton descendant (Ò)", "Falling tone (Ò)"),
                 ("Signification : Rive sablonneuse du fleuve Wouri",
                  "Meaning: Sandy bank of the Wouri river")),
        ],
        "A",
        ("Excellent ! Ton haut confirmé", "Excellent! High tone confirmed"),
        ("Identification acoustique parfaite", "Perfect acoustic identification"),
        (("Le saviez-vous ? • Règle tonale Douala", "Did you know? • Douala tone rule"),
         ("En langue Douala (bantu A.24), les variations de hauteur vocale sont strictement "
          "lexicales. Dire « Mwélē » avec un ton haut désigne l'astre solaire, tandis que "
          "« Mwèlè » avec un ton bas évoque les rives sablonneuses côtières.",
          "In Douala (Bantu A.24), pitch variation is strictly lexical. Saying “Mwélē” "
          "with a high tone means the sun, while “Mwèlè” with a low tone evokes the sandy "
          "coastal banks.")),
    ),
    _question(
        "q4",
        ("Écoutez et identifiez le contour tonal", "Listen and identify the tone contour"),
        ("Un contour montant puis descendant distingue ces deux formes verbales.",
         "A rising-then-falling contour separates these two verb forms."),
        "0:04",
        [
            _opt("A", "Na tóndi", ("Ton haut médian", "Mid-high tone"),
                 ("Signification : J'aime (présent)", "Meaning: I love (present)")),
            _opt("B", "Na tòndi", ("Ton bas médian", "Mid-low tone"),
                 ("Signification : J'ai aimé (accompli)", "Meaning: I loved (completed)")),
            _opt("C", "Na tondí", ("Ton haut final", "Final high tone"),
                 ("Signification : Forme interrogative", "Meaning: Interrogative form")),
        ],
        "A",
        ("Excellent ! Contour montant confirmé", "Excellent! Rising contour confirmed"),
        ("Le présent est bien marqué", "The present tense is clearly marked"),
        (("Le saviez-vous ? • Temps et ton", "Did you know? • Tense and tone"),
         ("En Douala, le temps verbal se marque souvent par le ton seul, sans changer une "
          "seule consonne. « Na tóndi » et « Na tòndi » ne diffèrent que par la hauteur.",
          "In Douala, verb tense is often marked by tone alone, without changing a single "
          "consonant. “Na tóndi” and “Na tòndi” differ only in pitch.")),
    ),
    _question(
        "q5",
        ("Écoutez et identifiez la salutation correcte",
         "Listen and identify the correct greeting"),
        ("Choisissez la forme de politesse employée à Douala en journée.",
         "Choose the polite form used in Douala during the day."),
        "0:03",
        [
            _opt("A", "Idibá", ("Ton haut final", "Final high tone"),
                 ("Signification : Bonjour (matin)", "Meaning: Good morning")),
            _opt("B", "Ebiámù", ("Ton descendant", "Falling tone"),
                 ("Signification : Salutation respectueuse", "Meaning: Respectful greeting")),
            _opt("C", "Nà bolo", ("Ton plat", "Level tone"),
                 ("Signification : Au travail / bon courage", "Meaning: To work / good luck")),
        ],
        "B",
        ("Parfait ! Salutation respectueuse", "Perfect! Respectful greeting"),
        ("Registre de politesse bien choisi", "Politeness register well chosen"),
        (("Le saviez-vous ? • Registres", "Did you know? • Registers"),
         ("« Ebiámù » marque le respect envers un aîné ou un notable. L'employer "
          "correctement compte autant que la prononciation dans les échanges familiaux.",
          "“Ebiámù” marks respect toward an elder or a notable. Using it correctly matters "
          "as much as pronunciation in family exchanges.")),
    ),
]


# --------------------------------------------------------------------------
# Seed
# --------------------------------------------------------------------------


def seed(db: Session) -> None:
    now = datetime.now(UTC)
    # Joining opens ten minutes ahead: the next multiple of five is always in.
    soon_at = now.replace(minute=now.minute // 5 * 5, second=0, microsecond=0) + timedelta(
        minutes=10)
    top_of_hour = now.replace(minute=0, second=0, microsecond=0)

    # The admin dashboard (admin/) signs in with this one.
    _user(db, id="u-admin", email="admin@nexly.dev", name="Nexly Admin", is_admin=True)

    student = _user(
        db,
        id="u-franck",
        email="franck@nexly.dev",
        name="Franck Bishu",
        level="A2",
        streak=12,
        minutes_learned=50 * (1 + len(PAST_LESSONS)),
        lessons_taken=1 + len(PAST_LESSONS),
        locale="fr",
        learning_languages=["douala", "ewondo"],
        goals=["roots", "grandparents"],
    )

    teachers = {spec["slug"]: _teacher(db, spec) for spec in TEACHERS}
    henriette = teachers["henriette-mbassi"]
    nadine = teachers["nadine-bella"]
    marc = teachers["marc-aurel-tchouente"]
    db.flush()

    # ---- Reviews ----------------------------------------------------------
    for slug, rows in REVIEWS.items():
        for index, (author, stars, days_ago, body) in enumerate(rows):
            db.merge(Review(id=f"rev-{slug}-{index}", teacher_id=slug, author_name=author,
                            rating=stars, body=body, created_at=now - timedelta(days=days_ago)))

    # ---- Availability: two weeks of weekday slots for every teacher --------
    hours = {
        henriette.id: (9, 16, 18), marc.id: (10, 14, 19), nadine.id: (11, 17, 20),
        "estelle-ngo-biyong": (8, 13, 18), "kevin-tabi": (9, 15, 19), "brice-fotso": (10, 16, 20),
        "samuel-nlend": (8, 10, 17), "boris-ngassa": (12, 18, 20), "grace-enow": (9, 14, 17),
    }
    for teacher_id, slot_hours in hours.items():
        for offset in range(0, 15):
            day = (now + timedelta(days=offset)).date()
            # Today always has slots, so the planner has a day to show.
            if offset and day.weekday() >= 5:
                continue
            for hour in slot_hours:
                db.merge(
                    AvailabilitySlot(
                        # Deterministic so re-seeding merges, and 36 chars like
                        # every id column (a readable name overflowed it).
                        id=str(uuid.uuid5(uuid.NAMESPACE_URL, f"nexly-slot/{teacher_id}/{day}/{hour}")),
                        teacher_id=teacher_id,
                        day=day,
                        start_time=time(hour, 0),
                        state="free",
                    )
                )

    # ---- The dev learner's lessons ----------------------------------------
    soon = _lesson(
        db,
        id="lesson-today",
        teacher_id=henriette.id,
        student_id=student.id,
        topic_fr="Douala: salutations & famille",
        topic_en="Douala: greetings & family",
        # Inside the join window, so the classroom can be opened right away.
        starts_at=soon_at,
        language_fr="Douala", language_en="Douala",
        level_fr="Débutant · A2", level_en="Beginner · A2",
        lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
        objectives_fr=["Saluer selon le moment de la journée",
                       "Présenter les membres de sa famille",
                       "Maîtriser les tons hauts et bas"],
        objectives_en=["Greet according to the time of day",
                       "Introduce your family members",
                       "Master high and low tones"],
        materials=[
            {"id": "m1", "label_fr": "20 salutations Douala.pdf",
             "label_en": "20 salutations Douala.pdf", "meta_fr": "PDF", "meta_en": "PDF",
             "icon": "picture-as-pdf", "asset_id": "asset-greetings"},
            {"id": "m2", "label_fr": "Tons hauts et bas.mp3",
             "label_en": "Tons hauts et bas.mp3", "meta_fr": "Audio", "meta_en": "Audio",
             "icon": "graphic-eq", "asset_id": "asset-tones"},
        ],
        teacher_note_fr="Révise les salutations de la dernière fois.",
        teacher_note_en="Review last time's greetings.",
    )
    _lesson(
        db,
        id="lesson-thursday",
        teacher_id=nadine.id,
        student_id=student.id,
        topic_fr="Ewondo: proverbes & contes",
        topic_en="Ewondo: proverbs & tales",
        starts_at=_at(now, 2, 14),
        language_fr="Ewondo", language_en="Ewondo",
        level_fr="Intermédiaire · A2", level_en="Intermediate · A2",
        lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
    )
    _lesson(
        db,
        id="lesson-past",
        teacher_id=henriette.id,
        student_id=student.id,
        topic_fr="Douala: les nombres", topic_en="Douala: numbers",
        starts_at=_at(now, -4, 15),
        status="completed",
        teacher_joined_at=_at(now, -4, 15),
        learner_joined_at=_at(now, -4, 15),
        language_fr="Douala", language_en="Douala", level_fr="A2", level_en="A2",
        lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
        objectives_fr=["Compter jusqu'à cent", "Donner un prix au marché"],
        objectives_en=["Count to a hundred", "Say a price at the market"],
        teacher_note_fr="Très bon rythme. Réécoute les nombres de 11 à 19.",
        teacher_note_en="Very good pace. Listen again to the numbers from 11 to 19.",
    )
    for index, (slug, days_ago, topic, objective, note) in enumerate(PAST_LESSONS):
        starts = _at(now, -days_ago, 15 + index % 3, 30 * (index % 2))
        first = index == len(PAST_LESSONS) - 1
        language = topic[0].split(":")[0]
        _lesson(
            db,
            id=f"lesson-past-{index}",
            teacher_id=slug,
            student_id=student.id,
            topic_fr=topic[0], topic_en=topic[1],
            starts_at=starts,
            status="completed",
            teacher_joined_at=starts, learner_joined_at=starts,
            language_fr=language, language_en=topic[1].split(":")[0],
            level_fr="A2", level_en="A2",
            lesson_type_fr="Leçon d'essai" if first else "Cours particulier",
            lesson_type_en="Trial lesson" if first else "One-to-one lesson",
            objectives_fr=[objective[0]], objectives_en=[objective[1]],
            teacher_note_fr=note[0], teacher_note_en=note[1],
        )
    # One that did not happen: Marc called it off, so the credit came back.
    _lesson(
        db, id="lesson-cancelled", teacher_id=marc.id, student_id=student.id,
        topic_fr="Camfranglais: les vannes", topic_en="Camfranglais: jokes",
        starts_at=_at(now, -8, 13), status="cancelled",
        language_fr="Camfranglais", language_en="Camfranglais",
        level_fr="B1", level_en="B1",
        lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
    )
    db.flush()

    for index, stars, highlights, comment in OWN_REVIEWS:
        slug, days_ago = PAST_LESSONS[index][:2]
        written = _at(now, -days_ago, 19)
        db.merge(SessionReview(id=f"srev-{index}", lesson_id=f"lesson-past-{index}",
                               author_id=student.id, rating=stars, highlights=highlights,
                               comment=comment, created_at=written))
        db.merge(Review(id=f"rev-own-{index}", teacher_id=slug, author_id=student.id,
                        author_name=student.name, rating=stars, body=comment,
                        created_at=written))
    db.flush()
    # What a teacher's page claims is what its reviews add up to.
    for teacher in teachers.values():
        count, average = (
            db.query(func.count(Review.id), func.avg(Review.rating))
            .filter(Review.teacher_id == teacher.id, Review.is_published.is_(True))
            .one()
        )
        teacher.reviews_count, teacher.rating = count, round(float(average or 0), 2)

    db.merge(
        LessonBoard(
            id="board-today",
            lesson_id=soon.id,
            title_fr="Salutations Douala", title_en="Douala greetings",
            vocab=[
                {"word": "Mbolo", "gloss_fr": "Bonjour", "gloss_en": "Hello"},
                {"word": "Na som", "gloss_fr": "Merci", "gloss_en": "Thank you"},
                {"word": "Ndòlo", "gloss_fr": "Amour", "gloss_en": "Love"},
                {"word": "Ebiámù", "gloss_fr": "Salutation respectueuse",
                 "gloss_en": "Respectful greeting"},
            ],
            phonetic_guide={"target": "Mbolo", "ipa": "mbɔ.lɔ",
                            "hint_fr": "Ton bas sur les deux syllabes.",
                            "hint_en": "Low tone on both syllables."},
        )
    )
    db.merge(LessonNote(id="note-today-1", lesson_id=soon.id, author_id=henriette.user_id,
                        body="On commence par les salutations du matin, puis la famille."))

    # ---- Henriette's roster -----------------------------------------------
    for person in ROSTER:
        learner = _user(db, id=person["id"], email=person["email"], name=person["name"],
                        level=person["level"])
        db.flush()
        kind = person["kind"]
        history: list[tuple[datetime, str]] = {
            # Several completed sessions and one coming up: "active".
            "active": [(_at(now, -7 * k, 14), "completed") for k in range(1, 13)]
            + [(top_of_hour + timedelta(hours=3), "confirmed")],
            # Taught recently, nothing booked: "pending".
            "pending": [(_at(now, -k, 11), "completed") for k in (1, 8, 15, 22)],
            # Booked but never taught yet: "new".
            "new": [(_at(now, 5, 11), "confirmed")],
            # Last lesson more than 30 days ago: "inactive".
            "inactive": [(_at(now, -k, 10), "completed") for k in (35, 42, 57)],
        }[kind]
        for index, (starts, state) in enumerate(history):
            _lesson(
                db,
                id=f"lesson-{person['id']}-{index}",
                teacher_id=henriette.id,
                student_id=learner.id,
                topic_fr="Douala: conversation guidée",
                topic_en="Douala: guided conversation",
                starts_at=starts,
                status=state,
                teacher_joined_at=starts if state == "completed" else None,
                learner_joined_at=starts if state == "completed" else None,
                language_fr="Douala", language_en="Douala",
                lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
                level_fr=person["level"], level_en=person["level"],
            )
        db.merge(
            LearnerNote(
                id=f"note-{person['id']}",
                teacher_id=henriette.id,
                student_id=learner.id,
                body=person["note"],
                kind=person["note_kind"],
                attachment=person.get("attachment", {}),
            )
        )

    db.merge(LearnerNote(id="note-u-franck", teacher_id=henriette.id, student_id=student.id,
                         body="Bonne progression sur les tons. Revoir la famille.",
                         kind="text"))

    # ---- Requests waiting for Henriette's answer ---------------------------
    for learner_id, starts, topic_fr, topic_en in [
        ("u-marcelle", _at(now, 3, 11), "Douala: préparer un mariage traditionnel",
         "Douala: getting ready for a traditional wedding"),
        ("u-alain", _at(now, 6, 14), "Douala: au téléphone avec la famille",
         "Douala: on the phone with family"),
    ]:
        _lesson(db, id=f"request-{learner_id}", teacher_id=henriette.id, student_id=learner_id,
                topic_fr=topic_fr, topic_en=topic_en, starts_at=starts, status="pending",
                lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson")

    # ---- Group sessions ---------------------------------------------------
    # Always on a Saturday afternoon, as its title says.
    saturday = now.replace(hour=15, minute=0, second=0, microsecond=0) + timedelta(
        days=(5 - now.weekday()) % 7 or 7)
    groups = [
        ("group-saturday", henriette, "Douala: conversation du samedi",
         "Douala: Saturday conversation club", saturday, 60, 6,
         ["u-alain", "u-valerie", "u-marcelle"]),
        ("group-tales", nadine, "Ewondo: contes à voix haute",
         "Ewondo: tales read aloud", _at(now, 8, 19), 50, 5,
         ["u-alain", "u-valerie", "u-marcelle", "u-christian", "u-franck"]),
        ("group-comedy", marc, "Camfranglais: atelier humour",
         "Camfranglais: comedy workshop", _at(now, 11, 18), 45, 6,
         ["u-franck"]),
    ]
    about = {
        "group-saturday": (
            "Une heure pour parler, sans exercice. Chacun raconte sa semaine en Douala et "
            "Henriette note les mots qui manquent.",
            "An hour of talking, no exercises. Everyone tells their week in Douala and "
            "Henriette writes down the missing words.", "Douala", "A2"),
        "group-tales": (
            "On lit un conte à plusieurs voix, puis on en parle. Le texte est envoyé la veille.",
            "We read a tale aloud together, then talk about it. The text is sent the day "
            "before.", "Ewondo", "A2"),
        "group-comedy": (
            "Expressions, vannes et petites scènes en Camfranglais. On rit, et on retient.",
            "Expressions, jokes and short scenes in Camfranglais. You laugh, and it sticks.",
            "Camfranglais", "B1"),
    }
    for gid, teacher, topic_fr, topic_en, starts, minutes, capacity, roster in groups:
        text_fr, text_en, language, level = about[gid]
        _lesson(
            db,
            id=gid,
            teacher_id=teacher.id,
            # Placeholder owner: on a group lesson the roster below is what counts.
            student_id=teacher.user_id,
            topic_fr=topic_fr,
            topic_en=topic_en,
            starts_at=starts,
            duration_minutes=minutes,
            capacity=capacity,
            description_fr=text_fr, description_en=text_en,
            language_fr=language, language_en=language,
            level_fr=level, level_en=level,
            lesson_type_fr="Session de groupe", lesson_type_en="Group session",
        )
        db.flush()
        for user_id in roster:
            db.merge(LessonParticipant(id=f"part-{gid}-{user_id}", lesson_id=gid,
                                       user_id=user_id, state="booked"))

    # Earlier Saturdays: who came is what the teacher was paid for.
    for weeks, came in [(3, ["u-alain", "u-valerie"]), (7, ["u-alain", "u-christian"]),
                        (11, ["u-alain", "u-christian"])]:
        held_at = saturday - timedelta(weeks=weeks)
        gid = f"group-past-{weeks}"
        text_fr, text_en, language, level = about["group-saturday"]
        _lesson(
            db, id=gid, teacher_id=henriette.id, student_id=henriette.user_id,
            topic_fr="Douala: conversation du samedi",
            topic_en="Douala: Saturday conversation club",
            starts_at=held_at, duration_minutes=60, capacity=6, status="completed",
            teacher_joined_at=held_at, learner_joined_at=held_at,
            description_fr=text_fr, description_en=text_en,
            language_fr=language, language_en=language, level_fr=level, level_en=level,
            lesson_type_fr="Session de groupe", lesson_type_en="Group session",
        )
        db.flush()
        for user_id in came:
            db.merge(LessonParticipant(id=f"part-{gid}-{user_id}", lesson_id=gid,
                                       user_id=user_id, state="attended"))
    db.flush()

    # ---- Earnings ---------------------------------------------------------
    # Made-up numbers: in the payment sandbox nothing is really sent. Dated
    # back so the new-account hold does not block a test withdrawal.
    db.merge(PayoutAccount(id="acct-momo", teacher_id=henriette.id, provider="mtn_momo",
                           label="MTN Mobile Money", masked_number="+237 67X XXX 842",
                           number_encrypted=encrypt_number("670000842"),
                           created_at=now - timedelta(days=90),
                           is_verified=True, is_default=True))
    db.merge(PayoutAccount(id="acct-orange", teacher_id=henriette.id,
                           provider="orange_money", label="Orange Money",
                           masked_number="+237 69X XXX 115",
                           number_encrypted=encrypt_number("690000115"),
                           created_at=now - timedelta(days=90),
                           is_verified=True, is_default=False))
    db.flush()
    _earnings(db, now, henriette)

    # ---- Recorded courses -------------------------------------------------
    for spec in COURSES + MORE_COURSES:
        course = db.merge(
            Course(
                id=spec["id"],
                teacher_id=spec["teacher"],
                title_fr=spec["title"][0], title_en=spec["title"][1],
                description_fr=spec["description"][0],
                description_en=spec["description"][1],
                level=spec["level"],
                language_slug=spec["language"],
                lesson_count=len(spec["lessons"]),
                minutes_per_lesson=spec["minutes"],
                is_published=True,
            )
        )
        db.flush()
        for position, (title_fr, title_en, minutes) in enumerate(spec["lessons"], start=1):
            # The newest lesson of a course nobody has finished yet is still to
            # be recorded, so the "coming soon" state stays visible.
            clip = None
            if spec["completed"] is None or position < len(spec["lessons"]):
                clip = f"clip-{course.id}-{position}"
                db.merge(MediaAsset(
                    id=clip, owner_id=f"u-{spec['teacher']}", kind="course_lesson",
                    storage_key=f"{DEMO}/lesson-{'ab'[position % 2]}.mp4?{course.id}-{position}",
                    name=f"{title_fr}.mp4", content_type="video/mp4", size_bytes=101_000,
                    status="ready", duration_seconds=20))
                db.flush()
            db.merge(CourseLesson(id=f"{course.id}-{position}", course_id=course.id,
                                  position=position, title_fr=title_fr,
                                  title_en=title_en, minutes=minutes, media_asset_id=clip))
        if spec["completed"] is not None:
            db.merge(CourseProgress(id=f"cp-{course.id}", course_id=course.id,
                                    user_id=student.id, completed_lessons=spec["completed"]))

    db.merge(
        Quiz(
            id="douala-foundations",
            course_id="douala-foundations",
            title_fr="Exercice d'écoute • Douala A1",
            title_en="Listening drill • Douala A1",
            hearts=5,
            questions=QUIZ_QUESTIONS,
        )
    )

    for course_id, (title, questions) in TEXT_QUIZZES.items():
        db.merge(Quiz(id=course_id, course_id=course_id, title_fr=title[0], title_en=title[1],
                      hearts=3, questions=questions))
    db.flush()
    for index, (quiz_id, xp, hearts, days_ago) in enumerate([
        ("camfranglais-street", 40, 2, 12), ("ewondo-proverbs", 50, 3, 7),
        ("douala-foundations", 80, 4, 3),
    ]):
        done = _at(now, -days_ago, 20)
        db.merge(QuizAttempt(id=f"attempt-{index}", quiz_id=quiz_id, user_id=student.id, xp=xp,
                             hearts_left=hearts, last_index=5, created_at=done,
                             completed_at=done))

    # ---- Messages ---------------------------------------------------------
    for aid, owner, name, kind, file, size in [
        ("asset-msg-sheet", henriette.user_id, "La famille en Douala.pdf", "application/pdf",
         "sheet.pdf", 1_500),
        ("asset-msg-photo", student.id, "Au marché.png", "image/png", "market.png", 18_125),
    ]:
        db.merge(MediaAsset(id=aid, owner_id=owner, kind="message_attachment",
                            storage_key=f"{DEMO}/{file}?{aid}", name=name, content_type=kind,
                            size_bytes=size, status="ready"))
    db.flush()
    attached = {("thread-henriette", 7): "asset-msg-sheet",
                ("thread-henriette", 10): "asset-msg-photo"}
    threads = [
        ("thread-henriette", henriette, student, [
            (student.id, "Bonjour Docteure, merci pour la leçon d'essai !", 24 * 40),
            (henriette.user_id, "Avec plaisir. Votre oreille est très bonne pour les tons.",
             24 * 40 - 1),
            (student.id, "Je peux réserver chaque semaine ?", 24 * 28),
            (henriette.user_id, "Oui, mes créneaux sont ouverts deux semaines à l'avance.",
             24 * 28 - 2),
            (student.id, "C'est réservé.", 24 * 28 - 3),
            (henriette.user_id, "Pensez à écouter dix minutes par jour, même en marchant.",
             24 * 19),
            (student.id, "Je le fais dans le bus, ça marche bien.", 24 * 19 - 4),
            (henriette.user_id, "Voici la fiche sur la famille, à relire avant la prochaine fois.",
             24 * 11),
            (student.id, "Reçue, merci. Comment dit-on la petite sœur de mon père ?", 24 * 10),
            (henriette.user_id, "On en parlera : le mot change selon l'âge. Bonne question !",
             24 * 10 - 1),
            (student.id, "J'ai essayé le vocabulaire au marché, regardez.", 24 * 5),
            (henriette.user_id, "Bravo ! La vendeuse a dû être surprise.", 24 * 5 - 1),
            (student.id, "Elle m'a fait un prix.", 24 * 5 - 1.2),
            (henriette.user_id, "Bonjour Franck ! Prêt pour notre session ?", 3),
            (student.id, "Oui ! J'ai révisé le vocabulaire de la famille.", 2.8),
            (henriette.user_id, "Parfait ! On commence par les salutations Douala.", 2.5),
            (henriette.user_id, "Gardez la fiche ouverte à côté de vous.", 2.4),
        ]),
        ("thread-nadine", nadine, student, [
            (nadine.user_id, "On lira deux proverbes à notre prochaine leçon. À bientôt !", 26),
        ]),
        ("thread-alain", henriette, db.get(User, "u-alain"), [
            ("u-alain", "Bonjour Docteure, je serai à l'heure aujourd'hui.", 5),
        ]),
        ("thread-marc", marc, student, [
            (student.id, "Salut Marc, on peut travailler les entretiens la prochaine fois ?", 51),
            (marc.user_id, "Bien sûr. Envoie-moi l'annonce et on simule l'entretien.", 50),
            (student.id, "Merci, je te l'envoie ce soir.", 49),
        ]),
        ("thread-estelle", teachers["estelle-ngo-biyong"], student, [
            (student.id, "Bonjour Estelle, le TCF demande quel niveau pour l'oral ?", 99),
            ("u-estelle-ngo-biyong", "Bonjour Franck ! Visez B2. Je vous ai préparé deux sujets.", 97),
        ]),
        ("thread-kevin", teachers["kevin-tabi"], student, [
            ("u-kevin-tabi", "Good work on the listening section today. Keep it up!", 170),
            (student.id, "Thanks Kevin, see you next time.", 169),
        ]),
        ("thread-valerie", henriette, db.get(User, "u-valerie"), [
            ("u-valerie", "Je vous ai envoyé mon enregistrement du conte.", 20),
            (henriette.user_id, "Bien reçu, je l'écoute ce soir.", 19),
        ]),
        ("thread-marcelle", henriette, db.get(User, "u-marcelle"), [
            ("u-marcelle", "Bonjour, le mariage de ma cousine approche. Est-ce faisable ?", 30),
            (henriette.user_id, "Oui, en nous concentrant sur les salutations et les vœux.", 29),
            ("u-marcelle", "Super, je vous ai envoyé une demande de leçon.", 6),
        ]),
        ("thread-christian", henriette, db.get(User, "u-christian"), [
            (henriette.user_id, "Bonjour Christian, on reprend quand vous voulez.", 24 * 14),
            ("u-christian", "Merci ! Je reviens après mes examens.", 24 * 13),
        ]),
    ]
    for tid, teacher, learner, messages in threads:
        thread = db.merge(Thread(id=tid, teacher_id=teacher.id, student_id=learner.id))
        db.flush()
        for index, (sender, body, hours_ago) in enumerate(messages):
            sent = now - timedelta(hours=hours_ago)
            # Answering means having read. Otherwise only recent ones are unread.
            answered = any(other != sender for other, _, _ in messages[index + 1:])
            asset = db.get(MediaAsset, attached.get((tid, index), ""))
            db.merge(ChatMessage(id=f"{tid}-{index}", thread_id=thread.id, sender_id=sender,
                                 body=body, sent_at=sent,
                                 attachment_asset_id=asset.id if asset else None,
                                 attachment_name=asset.name if asset else None,
                                 read_at=sent + timedelta(minutes=5)
                                 if answered or hours_ago > 24 else None))

    _account_extras(db, now, student, henriette, nadine)
    _admin_desk(db, now, henriette)
    db.commit()


def _earnings(db: Session, now: datetime, henriette: Teacher) -> None:
    """One ledger entry per lesson that pays, by the same rules as the app, and
    Henriette's withdrawals, each the exact sum of the entries behind it."""
    entries: list[tuple[LedgerEntry, datetime]] = []
    lessons = db.query(Lesson).filter(Lesson.status.in_(("completed", "confirmed", "pending")))
    for lesson in lessons.order_by(Lesson.starts_at, Lesson.id):
        rate = lesson.teacher.rate_xaf
        if lesson.capacity > 1:
            seats = db.query(LessonParticipant).filter_by(lesson_id=lesson.id, state="attended")
            owed = [group_seat_gross(rate)] * seats.count()
        else:
            trial = lesson.lesson_type_en == "Trial lesson"
            owed = [lesson_gross(rate, TRIAL if trial else "single")]
        for seat, gross in enumerate(owed):
            entry = earning(lesson, gross)
            entry.id = f"led-{lesson.id}" + (f"-{seat}" if lesson.capacity > 1 else "")
            # Owed from the day it was booked; released once the lesson is over.
            entry.created_at = min(lesson.starts_at, now - timedelta(days=1 + len(entries) % 4))
            free_at = lesson.starts_at + timedelta(hours=settings.payout_hold_hours)
            if lesson.status == "completed" and free_at <= now:
                entry.state = "payable"
            entries.append((entry, free_at))

    claimed: set[str] = set()
    number = {"mtn_momo": "+237 67X XXX 842", "orange_money": "+237 69X XXX 115"}
    for pid, days_ago, account, provider, state in [
        ("payout-1", 60, "acct-orange", "orange_money", "paid"),
        ("payout-2", 32, "acct-momo", "mtn_momo", "paid"),
        # Refused, so its entries went back to the balance and left with the next.
        ("payout-3", 12, "acct-orange", "orange_money", "failed"),
        ("payout-4", 11, "acct-momo", "mtn_momo", "paid"),
    ]:
        sent = _at(now, -days_ago, 9)
        behind = [e for e, free_at in entries
                  if e.teacher_id == henriette.id and e.state == "payable"
                  and free_at <= _at(now, -(11 if state == "failed" else days_ago), 9)
                  and e.id not in claimed]
        db.merge(Payout(id=pid, teacher_id=henriette.id, account_id=account,
                        amount_xaf=sum(e.teacher_payable_xaf for e in behind),
                        destination=provider, destination_number=number[provider],
                        status=state, sent_at=sent, created_at=sent, updated_at=sent,
                        error="The operator refused the transfer" if state == "failed" else ""))
        db.flush()
        if state == "paid":
            for entry in behind:
                entry.state, entry.payout_id = "paid", pid
                claimed.add(entry.id)
    for entry, _ in entries:
        db.merge(entry)
    db.flush()


def _account_extras(db: Session, now: datetime, student: User, henriette: Teacher,
                    nadine: Teacher) -> None:
    """What the account pages show: notifications, purchases, a blocked
    person, an application in progress and a teacher's files."""

    def note(nid: str, user_id: str, kind: str, hours_ago: float, *, read: bool, **data) -> None:
        at = now - timedelta(hours=hours_ago)
        # Marked as sent, so the worker does not email demo news to anyone.
        db.merge(Notification(id=nid, user_id=user_id, kind=kind, data=data, created_at=at,
                              delivered_at=at, read_at=at if read else None))

    today, thursday = db.get(Lesson, "lesson-today"), db.get(Lesson, "lesson-thursday")
    club = db.get(Lesson, "group-saturday")
    request = db.get(Lesson, "request-u-marcelle")
    note("ntf-f1", student.id, "booking_accepted", 2, read=False,
         person=nadine.name, **events.about(thursday))
    note("ntf-f2", student.id, "booking_confirmed", 20, read=False,
         person=henriette.name, **events.about(today))
    note("ntf-f3", student.id, "credits_added", 24 * 5, read=True, count=5)
    note("ntf-f4", student.id, "credits_added", 24 * 40, read=True, count=10)
    note("ntf-f5", student.id, "cancelled_by_teacher", 24 * 9, read=True,
         person="Marc Aurel Tchouente", **events.about(db.get(Lesson, "lesson-cancelled")))
    note("ntf-f6", student.id, "booking_confirmed", 24 * 13, read=True,
         person=henriette.name, **events.about(db.get(Lesson, "lesson-past-1")))
    note("ntf-f7", student.id, "booking_confirmed", 24 * 25, read=True,
         person=nadine.name, **events.about(db.get(Lesson, "lesson-past-4")))
    note("ntf-f8", student.id, "credits_added", 24 * 43, read=True, count=1)
    note("ntf-h1", henriette.user_id, "booking_request", 1, read=False,
         person="Marcelle Kuate", **events.about(request))
    note("ntf-h2", henriette.user_id, "group_joined", 7, read=False,
         person="Alain Nguemo", **events.about(club))
    note("ntf-h3", henriette.user_id, "review_new", 24 * 9, read=True,
         person="Sandrine K.", count=5, id=henriette.id)
    for nid, pid in [("ntf-h4", "payout-4"), ("ntf-h5", "payout-3")]:
        payout = db.get(Payout, pid)
        hours = (now - payout.created_at).total_seconds() / 3600
        note(nid, henriette.user_id, f"payout_{payout.status}", hours, read=True,
             amount=payout.amount_xaf, note=payout.destination_number)

    for index, slug in enumerate(("henriette-mbassi", "nadine-bella", "kevin-tabi")):
        db.merge(FavoriteTeacher(id=f"fav-{index}", user_id=student.id, teacher_id=slug,
                                 created_at=now - timedelta(days=10 * index + 3)))

    for pid, user_id, days_ago, pack, state in [
        ("pay-franck-1", student.id, 5, "pack5", "successful"),
        ("pay-franck-2", student.id, 6, "pack5", "expired"),
        ("pay-franck-3", student.id, 40, "pack10", "successful"),
        ("pay-franck-4", student.id, 43, TRIAL, "successful"),
        ("pay-alain-1", "u-alain", 86, "pack10", "successful"),
        ("pay-alain-2", "u-alain", 17, "pack10", "successful"),
        ("pay-valerie-1", "u-valerie", 24, "pack10", "successful"),
        ("pay-valerie-2", "u-valerie", 2, "pack5", "failed"),
        ("pay-marcelle-1", "u-marcelle", 4, "pack5", "successful"),
        ("pay-christian-1", "u-christian", 82, "pack10", "successful"),
    ]:
        chosen = PACKAGES[pack]
        db.merge(Payment(id=pid, user_id=user_id, provider_ref=f"demo-{pid}",
                         amount_xaf=chosen["amount_xaf"], credits=chosen["credits"], status=state,
                         created_at=now - timedelta(days=days_ago)))

    db.flush()
    # What is left on each Pass: bought, less one per lesson or group seat.
    for person in ("u-franck", *(p["id"] for p in ROSTER)):
        bought = db.query(func.sum(Payment.credits)).filter_by(user_id=person, status="successful")
        lessons = db.query(Lesson).filter(Lesson.student_id == person, Lesson.capacity == 1,
                                          Lesson.status != "cancelled")
        seats = db.query(LessonParticipant).filter_by(user_id=person)
        db.get(User, person).pass_credits = bought.scalar() - lessons.count() - seats.count()

    _user(db, id="u-rodrigue", email="rodrigue@nexly.dev", name="Rodrigue Manga")
    db.flush()
    db.merge(Block(id="block-franck-1", blocker_id=student.id, blocked_id="u-rodrigue"))

    # Valérie has filled in two steps of the teacher application.
    db.merge(TeacherApplication(
        id="application-valerie", user_id="u-valerie", status="draft",
        profile={
            "headline": "Ewondo pour les enfants de la diaspora",
            "bio": "Institutrice à Ebolowa pendant huit ans, j'apprends l'Ewondo aux enfants "
                   "avec des chansons, des comptines et des jeux de cartes.",
            "city": "Ebolowa", "credential": "Institutrice, ENIEG d'Ebolowa",
        },
        languages=[{"slug": "ewondo", "level": "native"}],
    ))

    # The library. Two of them are attached to today's lesson.
    for aid, name, kind, file, size, days_ago in [
        ("asset-greetings", "20 salutations Douala.pdf", "application/pdf", "sheet.pdf", 1_500, 3),
        ("asset-tones", "Tons hauts et bas.mp3", "audio/mpeg", "tones.mp3", 24_521, 12),
        ("asset-market", "Au marché, images.png", "image/png", "market.png", 18_125, 20),
        ("asset-numbers", "Les nombres jusqu'à cent.pdf", "application/pdf", "sheet.pdf", 1_500, 33),
        ("asset-family", "La famille proche.pdf", "application/pdf", "sheet.pdf", 1_500, 47),
    ]:
        db.merge(MediaAsset(id=aid, owner_id=henriette.user_id, kind="lesson_material",
                            storage_key=f"{DEMO}/{file}?{aid}", name=name, content_type=kind,
                            size_bytes=size, status="ready",
                            created_at=now - timedelta(days=days_ago)))


def _admin_desk(db: Session, now: datetime, henriette: Teacher) -> None:
    """What the admin dashboard has to deal with, and what was already done."""
    admin = db.get(User, "u-admin")

    def did(aid: str, days_ago: float, action: str, kind: str, target: str, note: str = "") -> None:
        db.merge(AdminAction(id=aid, created_at=now - timedelta(days=days_ago), actor_id=admin.id,
                             actor_name=admin.name, action=action, target_type=kind,
                             target_id=target, note=note))

    def lang(slug: str, name: str, level: str) -> dict:
        return {"slug": slug, "level": level, "name": name}

    # ---- Applications -----------------------------------------------------
    _user(db, id="u-solange", email="solange@nexly.dev", name="Solange Mvondo")
    _user(db, id="u-yannick", email="yannick@nexly.dev", name="Yannick Djoumessi")
    _user(db, id="u-pascal", email="pascal@nexly.dev", name="Pascal Ekwalla")
    db.flush()
    for key, user_id, status, days_ago, city, headline, credential, bio, languages, note in [
        ("solange", "u-solange", "pending", 1, "Mbalmayo", "Ewondo par le chant",
         "Cheffe de chœur, paroisse de Mbalmayo",
         "Je dirige une chorale depuis douze ans. J'apprends l'Ewondo par les chants : les tons "
         "viennent naturellement quand on les chante avant de les parler.",
         [lang("ewondo", "Ewondo", "native")], ""),
        ("pascal", "u-pascal", "pending", 3, "Douala", "Douala et anglais pour le tourisme",
         "Guide touristique agréé",
         "Je fais visiter Douala en trois langues. Mes leçons se passent comme une visite : on "
         "se promène en images et vous commentez ce que vous voyez.",
         [lang("douala", "Douala", "native"), lang("anglais", "English", "fluent")], ""),
        ("yannick", "u-yannick", "rejected", 15, "Dschang", "Medumba pour tous",
         "Étudiant en lettres",
         "Je parle Medumba avec ma famille et je voudrais le transmettre à ceux qui ont grandi "
         "loin du village, avec des leçons simples et régulières.",
         [lang("medumba", "Bamileke / Medumba", "fluent")],
         "La vidéo est trop sombre et le son coupe. Refilmez-la près d'une fenêtre, puis "
         "renvoyez votre candidature."),
        ("henriette", henriette.user_id, "approved", 210, henriette.city, henriette.headline_fr,
         henriette.credential_fr, henriette.bio_fr,
         [lang("douala", "Douala", "native"), lang("ewondo", "Ewondo", "fluent")], ""),
    ]:
        video, sent = f"intro-{key}", now - timedelta(days=days_ago)
        reviewed = None if status == "pending" else sent + timedelta(days=1)
        db.merge(MediaAsset(id=video, owner_id=user_id, kind="lesson_intro",
                            storage_key=f"{DEMO}/intro.mp4?{key}", name="presentation.mp4",
                            content_type="video/mp4", size_bytes=100_706, status="ready",
                            duration_seconds=20, created_at=sent))
        db.merge(TeacherApplication(
            id=f"application-{key}", user_id=user_id, status=status, step=4,
            profile={"headline": headline, "bio": bio, "city": city, "credential": credential},
            languages=languages, intro_video_url=video,
            intro_video_meta={"assetId": video, "file": "presentation.mp4", "duration": "0:20",
                              "size": "0.1 MB"},
            charter_accepted_at=sent, submitted_at=sent, reviewed_at=reviewed,
            reviewer_note=note, created_at=sent - timedelta(days=2),
        ))
        if reviewed:
            did(f"act-app-{key}", days_ago - 1, f"application.{status}", "application",
                f"application-{key}", note)
    henriette.intro_video_url = f"{DEMO}/intro.mp4"
    db.merge(Notification(id="ntf-y1", user_id="u-yannick", kind="application_rejected",
                          data={"id": "application-yannick",
                                "note": "La vidéo est trop sombre et le son coupe."},
                          created_at=now - timedelta(days=14),
                          delivered_at=now - timedelta(days=14)))

    # ---- Moderation -------------------------------------------------------
    for rid, reporter, about, lesson, reason, hours_ago, status, note, detail in [
        ("report-1", "u-valerie", "u-rodrigue", None, "scam", 5, "open", "",
         "Cette personne m'a demandé de payer mes leçons directement par téléphone, en dehors "
         "de Nexly, avec une remise."),
        ("report-2", "u-franck", "u-marc-aurel-tchouente", "lesson-past-2", "noshow", 20, "open", "",
         "La leçon a commencé avec quinze minutes de retard et s'est terminée à l'heure prévue."),
        ("report-3", "u-christian", "u-rodrigue", None, "harassment", 24 * 13, "dismissed",
         "Échange relu en entier : un désaccord, sans insulte ni menace.",
         "Il m'a répondu sèchement dans la séance de groupe et j'ai trouvé cela déplacé."),
    ]:
        made = now - timedelta(hours=hours_ago)
        done = None if status == "open" else made + timedelta(hours=6)
        db.merge(Report(id=rid, reporter_id=reporter, reported_user_id=about, lesson_id=lesson,
                        reason=reason, detail=detail, status=status, created_at=made,
                        resolved_at=done, resolved_by_id=admin.id if done else None,
                        resolution_note=note))
        if done:
            did(f"act-{rid}", hours_ago / 24 - 0.25, f"queue.{status}", "report", rid, note)
    for fid, user_id, category, score, hours_ago, status, note, detail in [
        ("flag-1", "u-rodrigue", "off_platform_payment", 0.82, 9, "open", "", "payer directement; remise"),
        ("flag-2", "u-rodrigue", "off_platform_payment", 0.71, 24 * 6, "actioned",
         "Rappel des règles envoyé.", "mon numéro"),
    ]:
        made = now - timedelta(hours=hours_ago)
        done = None if status == "open" else made + timedelta(hours=3)
        db.merge(ModerationFlag(id=fid, subject_type="message", subject_id=f"demo-{fid}",
                                user_id=user_id, category=category, score=score, status=status,
                                detail=detail, created_at=made, resolved_at=done,
                                resolved_by_id=admin.id if done else None, resolution_note=note))
        if done:
            did(f"act-{fid}", hours_ago / 24 - 0.1, f"queue.{status}", "flag", fid, note)


def main() -> int:
    if settings.env == "production":
        print("Refusing to seed a production database.", file=sys.stderr)
        return 1

    if "--reset" in sys.argv:
        print("Dropping all tables...")
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)

    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()

    print("Seeded. Dev accounts (password: " + DEV_PASSWORD + "):")
    print("  admin    admin@nexly.dev       (admin/ dashboard)")
    print("  learner  franck@nexly.dev")
    print("  teacher  henriette@nexly.dev   (also marc@, nadine@, estelle@, kevin@, ...)")
    print("  roster   alain@, valerie@, marcelle@, christian@ nexly.dev")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
