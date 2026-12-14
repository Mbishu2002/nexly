"""Development seed: the content every screen of the app renders.

This is the single source of demo data. The Expo app has no mock adapter or
fixtures: it always talks to this API, so a fresh database needs this seed
before the app shows anything.

    python -m app.db.seed          # idempotent: safe to re-run
    python -m app.db.seed --reset  # drop everything first

Never run this against production: it creates accounts with known passwords.
"""

from __future__ import annotations

import sys
import uuid
from datetime import UTC, datetime, time, timedelta

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import Base, SessionLocal, engine
from app.services.payouts import encrypt_number
from app.models import (
    AvailabilitySlot,
    ChatMessage,
    Course,
    CourseLesson,
    CourseProgress,
    LearnerNote,
    LedgerEntry,
    Lesson,
    LessonBoard,
    LessonNote,
    LessonParticipant,
    Payout,
    PayoutAccount,
    Quiz,
    Review,
    Teacher,
    Thread,
    User,
)

DEV_PASSWORD = "nexly-dev-password"

UNSPLASH = "https://images.unsplash.com/photo-{}?auto=format&fit=crop&crop=faces&w=256&h=256&q=80"
COVER = "https://images.unsplash.com/photo-{}?auto=format&fit=crop&w=960&h=540&q=80"
PORTRAITS = {
    "henriette-mbassi": UNSPLASH.format("1573496799515-eebbb63814f2"),
    "marc-aurel-tchouente": UNSPLASH.format("1614023342667-6f060e9d1e04"),
    "nadine-bella": UNSPLASH.format("1573497019418-b400bb3ab074"),
}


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
        "badge": ("🇨🇲 Locutrice native", "🇨🇲 Native speaker"),
        "badge_icon": "graphic-eq",
        "rating": 4.98,
        "reviews": 124,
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
        "rating": 4.92,
        "reviews": 88,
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
        "credential": ("Conteuse certifiée • Patrimoine oral",
                       "Certified storyteller • Oral heritage"),
        "badge": ("Maîtresse d'Ewondo", "Ewondo master"),
        "badge_icon": "celebration",
        "rating": 5.0,
        "reviews": 65,
        "rate": 4500,
        "languages": ["ewondo", "medumba"],
        "skills": [
            _skill("Ewondo", "Ewondo", "Natif", "Native"),
            _skill("Français", "French", "Natif", "Native"),
        ],
        "tags": (["Idéal débutants", "Immersion culturelle", "Contes & proverbes Ewondo"],
                 ["Beginner friendly", "Cultural immersion", "Ewondo tales & proverbs"]),
    },
    # International languages (catalog.INTERNATIONAL_SLUGS). No portrait: the
    # app falls back to initials.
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
        "rating": 4.95,
        "reviews": 52,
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
        "rating": 4.9,
        "reviews": 71,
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
        "rating": 4.88,
        "reviews": 39,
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
]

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


def _user(db: Session, **fields) -> User:
    fields.setdefault("password_hash", hash_password(DEV_PASSWORD))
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
            credential_fr=spec["credential"][0],
            credential_en=spec["credential"][1],
            badge_fr=spec["badge"][0],
            badge_en=spec["badge"][1],
            badge_icon=spec["badge_icon"],
            rating=spec["rating"],
            reviews_count=spec["reviews"],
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
         ("« Ndòlo » (amour) est l'un des mots Douala les plus connus de la diaspora — on "
          "l'entend dans le makossa et les chants de mariage traditionnels du Littoral.",
          "“Ndòlo” (love) is one of the best-known Douala words in the diaspora — you hear "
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

    # The admin dashboard (admin/) signs in with this one.
    _user(db, id="u-admin", email="admin@nexly.dev", name="Nexly Admin", is_admin=True)

    student = _user(
        db,
        id="u-franck",
        email="franck@nexly.dev",
        name="Franck Bishu",
        level="A2",
        streak=12,
        minutes_learned=640,
        lessons_taken=14,
        pass_credits=4,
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
    for rid, teacher, author, rating, body in [
        ("rev-1", henriette, "Sandrine K.", 5,
         "Henriette explique les tons Douala avec une patience incroyable. "
         "Ma grand-mère m'a compris au téléphone !"),
        ("rev-2", henriette, "Eric N.", 5,
         "Structuré, chaleureux et toujours ponctuel. Le travail sur les proverbes "
         "est le moment fort de ma semaine."),
        ("rev-3", nadine, "Joëlle A.", 5,
         "Les contes de Nadine rendent l'Ewondo vivant. Idéal pour débuter."),
        ("rev-4", marc, "Patrick T.", 5,
         "Super préparation pour mes entretiens en anglais, et beaucoup d'humour."),
    ]:
        db.merge(Review(id=rid, teacher_id=teacher.id, author_name=author,
                        rating=rating, body=body))

    # ---- Availability: two weeks of weekday slots for every teacher --------
    hours = {
        henriette.id: (9, 16, 18), marc.id: (10, 14, 19), nadine.id: (11, 17, 20),
        "estelle-ngo-biyong": (8, 13, 18), "kevin-tabi": (9, 15, 19), "brice-fotso": (10, 16, 20),
    }
    for teacher_id, slot_hours in hours.items():
        for offset in range(1, 15):
            day = (now + timedelta(days=offset)).date()
            if day.weekday() >= 5:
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
        topic_fr="Douala — salutations & famille",
        topic_en="Douala — greetings & family",
        cover_url=COVER.format("1523050854058-8df90110c9f1"),
        # Inside the join window, so the classroom can be opened right away.
        starts_at=now + timedelta(minutes=8),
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
            {"id": "m1", "label_fr": "Fiche — 20 salutations",
             "label_en": "Handout — 20 greetings", "meta_fr": "PDF · 2 pages",
             "meta_en": "PDF · 2 pages", "icon": "picture-as-pdf"},
            {"id": "m2", "label_fr": "Audio — tons Douala",
             "label_en": "Audio — Douala tones", "meta_fr": "4 min",
             "meta_en": "4 min", "icon": "graphic-eq"},
        ],
        teacher_note_fr="Révise les salutations de la dernière fois.",
        teacher_note_en="Review last time's greetings.",
    )
    _lesson(
        db,
        id="lesson-thursday",
        teacher_id=nadine.id,
        student_id=student.id,
        topic_fr="Ewondo — proverbes & contes",
        topic_en="Ewondo — proverbs & tales",
        starts_at=now + timedelta(days=2, hours=3),
        language_fr="Ewondo", language_en="Ewondo",
        level_fr="Intermédiaire · A2", level_en="Intermediate · A2",
        lesson_type_fr="Cours particulier", lesson_type_en="One-to-one lesson",
    )
    _lesson(
        db,
        id="lesson-past",
        teacher_id=henriette.id,
        student_id=student.id,
        topic_fr="Douala — les nombres", topic_en="Douala — numbers",
        starts_at=now - timedelta(days=4),
        status="completed",
    )
    db.flush()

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
        history: list[tuple[timedelta, str]] = {
            # Several completed sessions and one coming up: "active".
            "active": [(-timedelta(days=7 * k), "completed") for k in range(1, 8)]
            + [(timedelta(hours=2), "confirmed")],
            # Taught recently, nothing booked: "pending".
            "pending": [(-timedelta(days=1), "completed"), (-timedelta(days=8), "completed"),
                        (-timedelta(days=15), "completed")],
            # Booked but never taught yet: "new".
            "new": [(timedelta(days=5, hours=1), "confirmed")],
            # Last lesson more than 30 days ago: "inactive".
            "inactive": [(-timedelta(days=35), "completed")],
        }[kind]
        for index, (delta, state) in enumerate(history):
            _lesson(
                db,
                id=f"lesson-{person['id']}-{index}",
                teacher_id=henriette.id,
                student_id=learner.id,
                topic_fr="Douala — conversation guidée",
                topic_en="Douala — guided conversation",
                starts_at=now + delta,
                status=state,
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

    # ---- Group sessions ---------------------------------------------------
    groups = [
        ("group-saturday", henriette, "Douala — conversation du samedi",
         "Douala — Saturday conversation club", timedelta(days=6, hours=2), 60, 6,
         ["u-alain", "u-valerie", "u-marcelle"]),
        ("group-tales", nadine, "Ewondo — contes à voix haute",
         "Ewondo — tales read aloud", timedelta(days=8, hours=5), 50, 5,
         ["u-alain", "u-valerie", "u-marcelle", "u-christian", "u-franck"]),
        ("group-comedy", marc, "Camfranglais — atelier humour",
         "Camfranglais — comedy workshop", timedelta(days=11, hours=6), 45, 6,
         ["u-franck"]),
    ]
    for gid, teacher, topic_fr, topic_en, delta, minutes, capacity, roster in groups:
        _lesson(
            db,
            id=gid,
            teacher_id=teacher.id,
            # Placeholder owner: on a group lesson the roster below is what counts.
            student_id=teacher.user_id,
            topic_fr=topic_fr,
            topic_en=topic_en,
            starts_at=now + delta,
            duration_minutes=minutes,
            capacity=capacity,
            lesson_type_fr="Session de groupe", lesson_type_en="Group session",
        )
        db.flush()
        for user_id in roster:
            db.merge(LessonParticipant(id=f"part-{gid}-{user_id}", lesson_id=gid,
                                       user_id=user_id, state="booked"))

    # ---- Earnings ---------------------------------------------------------
    # A made-up number: in the Fapshi sandbox nothing is really sent. Dated
    # back so the new-account hold does not block a test withdrawal.
    db.merge(PayoutAccount(id="acct-momo", teacher_id=henriette.id, provider="mtn_momo",
                           label="MTN Mobile Money", masked_number="+237 67X XXX 842",
                           number_encrypted=encrypt_number("670000842"),
                           created_at=now - timedelta(days=30),
                           is_verified=True, is_default=True))
    db.merge(PayoutAccount(id="acct-orange", teacher_id=henriette.id,
                           provider="orange_money", label="Orange Money",
                           masked_number="+237 69X XXX 115",
                           is_verified=False, is_default=False))

    completed = [f"lesson-u-alain-{k}" for k in range(7)] + [
        "lesson-u-valerie-0", "lesson-u-valerie-1", "lesson-u-valerie-2", "lesson-past",
    ]
    for index, lesson_id in enumerate(completed):
        db.merge(
            LedgerEntry(
                id=f"led-{lesson_id}",
                lesson_id=lesson_id,
                teacher_id=henriette.id,
                gross_xaf=6500,
                platform_fee_xaf=975,
                teacher_payable_xaf=5525,
                # The most recent two are still inside the escrow window.
                state="held" if index in (0, 7) else "payable",
                created_at=now - timedelta(days=index * 3),
            )
        )
    db.merge(Payout(id="payout-1", teacher_id=henriette.id, amount_xaf=120000,
                    destination="orange_money", destination_number="+237 69X XXX 115",
                    status="paid", created_at=now - timedelta(days=11)))

    # ---- Recorded courses -------------------------------------------------
    for spec in COURSES:
        course = db.merge(
            Course(
                id=spec["id"],
                teacher_id=spec["teacher"],
                title_fr=spec["title"][0], title_en=spec["title"][1],
                description_fr=spec["description"][0],
                description_en=spec["description"][1],
                level=spec["level"],
                lesson_count=len(spec["lessons"]),
                minutes_per_lesson=spec["minutes"],
                is_published=True,
            )
        )
        db.flush()
        for position, (title_fr, title_en, minutes) in enumerate(spec["lessons"], start=1):
            # No media_asset_id: recordings are uploaded through /v1/media once R2
            # is configured. Until then the app shows each lesson as coming soon.
            db.merge(CourseLesson(id=f"{course.id}-{position}", course_id=course.id,
                                  position=position, title_fr=title_fr,
                                  title_en=title_en, minutes=minutes))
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

    # ---- Messages ---------------------------------------------------------
    threads = [
        ("thread-henriette", henriette, student, [
            (henriette.user_id, "Bonjour Franck ! Prêt pour la session de demain ?", 3),
            (student.id, "Oui ! J'ai révisé le vocabulaire de la famille.", 2.8),
            (henriette.user_id, "Parfait ! On révise les salutations Douala demain.", 2.5),
        ]),
        ("thread-nadine", nadine, student, [
            (nadine.user_id, "J'ai joint la fiche de proverbes — à jeudi !", 26),
        ]),
        ("thread-alain", henriette, db.get(User, "u-alain"), [
            ("u-alain", "Bonjour Docteure, je serai à l'heure aujourd'hui.", 5),
        ]),
    ]
    for tid, teacher, learner, messages in threads:
        thread = db.merge(Thread(id=tid, teacher_id=teacher.id, student_id=learner.id))
        db.flush()
        for index, (sender, body, hours_ago) in enumerate(messages):
            db.merge(ChatMessage(id=f"{tid}-{index}", thread_id=thread.id, sender_id=sender,
                                 body=body, sent_at=now - timedelta(hours=hours_ago)))

    db.commit()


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
    print("  teacher  henriette@nexly.dev   (also marc@, nadine@)")
    print("  roster   alain@, valerie@, marcelle@, christian@ nexly.dev")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
