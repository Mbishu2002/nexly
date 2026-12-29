"""Written content for the development seed: reviews, courses and quizzes.

Data only. `seed.py` decides the dates, the ids and the money, so that every
figure the pages show can be recomputed from rows.
"""

from __future__ import annotations

Pair = tuple[str, str]

# Per teacher: (author, stars, days ago, text). Written as real people write,
# in the language they chose; reviews are never translated.
REVIEWS: dict[str, list[tuple[str, int, int, str]]] = {
    "henriette-mbassi": [
        ("Sandrine K.", 5, 9,
         "Henriette explique les tons Douala avec une patience incroyable. "
         "Ma grand-mère m'a compris au téléphone !"),
        ("Eric N.", 5, 31,
         "Structuré, chaleureux et toujours ponctuel. Le travail sur les proverbes "
         "est le moment fort de ma semaine."),
        ("Naomi E.", 5, 52,
         "I grew up in London without speaking Douala. After two months I can greet my "
         "uncles properly."),
        ("Rosine D.", 4, 78,
         "Très bonne enseignante. J'aurais aimé plus d'exercices à faire entre les leçons."),
        ("Didier M.", 5, 104, "On parle dès la première minute. C'est ce que je cherchais."),
        ("Claire T.", 5, 149, "Clear, kind and very well prepared. The sheets are useful too."),
    ],
    "marc-aurel-tchouente": [
        ("Patrick T.", 5, 44,
         "Super préparation pour mes entretiens en anglais, et beaucoup d'humour."),
        ("Mireille F.", 5, 61, "Les jeux de rôle m'ont enlevé la peur de parler en réunion."),
        ("Jordan A.", 4, 83, "Fun lessons. I finally get my cousins' jokes in Camfranglais."),
        ("Serge B.", 3, 120,
         "Bon contenu, mais la leçon a commencé avec quelques minutes de retard."),
        ("Lydie O.", 5, 158, "J'ai eu le poste ! Merci pour les simulations d'entretien."),
    ],
    "nadine-bella": [
        ("Joëlle A.", 5, 16, "Les contes de Nadine rendent l'Ewondo vivant. Idéal pour débuter."),
        ("Thierry M.", 5, 39, "Ma fille de neuf ans attend sa leçon toute la semaine."),
        ("Hannah B.", 5, 70, "Gentle and patient. I learned a whole tale by heart."),
        ("Aline E.", 4, 98, "Très agréable. Un peu rapide pour moi au début, puis elle s'est adaptée."),
        ("Bertrand O.", 5, 133, "J'ai raconté un conte au mariage de ma sœur. Tout le monde a ri."),
    ],
    "estelle-ngo-biyong": [
        ("Fabrice L.", 5, 12, "B2 obtenu au TCF Canada. Les corrections écrites font la différence."),
        ("Priya S.", 5, 35, "She knows exactly what the DELF examiners look for."),
        ("Ghislaine W.", 5, 66, "Un plan clair, semaine par semaine. Je savais toujours où j'en étais."),
        ("Moussa D.", 4, 91, "Exigeante, et c'est tant mieux. Prévoyez du travail à la maison."),
        ("Carine P.", 5, 140, "Mes deux tentatives précédentes avaient échoué. Celle-ci non."),
    ],
    "kevin-tabi": [
        ("Doris N.", 5, 14, "Went from 6 to 7.5 in IELTS speaking. The mock exams felt like the real one."),
        ("Yvan K.", 5, 48, "Des conseils simples et précis pour l'écrit. Très bon suivi."),
        ("Laetitia M.", 4, 73, "Good teacher. The homework load is heavy, but it works."),
        ("Ahmed R.", 5, 110, "Kevin rebuilt my essay structure in three lessons."),
        ("Solène G.", 5, 152, "Admise à l'université de Leeds. Merci Kevin !"),
    ],
    "brice-fotso": [
        ("Arnaud P.", 5, 21, "Goethe B1 réussi. Il connaît aussi très bien les démarches de visa."),
        ("Vanessa T.", 5, 57, "Les conseils sur la vie à Leipzig valent autant que les leçons."),
        ("Emile J.", 4, 88, "La grammaire allemande devient logique avec lui."),
        ("Christelle N.", 5, 126, "J'ai signé mon contrat d'Ausbildung. Danke Brice !"),
    ],
    "samuel-nlend": [
        ("Pauline N.", 5, 10, "Enfin un enseignant de Bassa ! Je peux répondre à mon grand-père."),
        ("Marcel B.", 5, 34, "Les proverbes sont toujours expliqués avec une histoire."),
        ("Ruth L.", 4, 63, "Warm and curious. I would like a few more written notes."),
        ("Hortense M.", 5, 95, "On apprend la langue et l'histoire de la famille en même temps."),
    ],
    "boris-ngassa": [
        ("Inès F.", 5, 18, "Boris m'a préparée aux funérailles de mon oncle à Bangangté. Précieux."),
        ("Daniel K.", 5, 46, "My father cried when I spoke Medumba to him."),
        ("Sylvie N.", 4, 80, "Beaucoup de vocabulaire utile. Les sons restent difficiles, il insiste."),
        ("Olivier T.", 5, 117, "Les explications sur la chefferie sont passionnantes."),
    ],
    "grace-enow": [
        ("Nadège S.", 5, 7, "J'ose enfin parler anglais au travail. Grace met tout de suite à l'aise."),
        ("Tunde A.", 5, 41, "My daughter passed her Cambridge First. Great with teenagers."),
        ("Franky M.", 4, 69, "Bonnes conversations, sur des sujets que j'ai choisis."),
        ("Elodie C.", 5, 102, "Clear accent, clear explanations, always on time."),
    ],
}

# What the main dev learner wrote after some of their lessons: index in
# seed.PAST_LESSONS, stars, highlight ids, text.
OWN_REVIEWS: list[tuple[int, int, list[str], str]] = [
    (0, 5, ["patience", "culture"], "Nadine prend le temps. J'ai pu me présenter en entier."),
    (1, 5, ["clarity", "pronunciation"], "Les tons sont enfin clairs pour moi."),
    (2, 4, ["culture"], "Très drôle. Il me faudra réécouter l'extrait."),
    (3, 5, ["clarity", "materials"], "J'ai négocié un prix en Douala sans regarder mes notes."),
    (6, 5, ["clarity"], "Des conseils directs, faciles à appliquer."),
]

# Courses the dev learner has not started ("completed" is None).
MORE_COURSES: list[dict] = [
    {
        "id": "medumba-greetings",
        "teacher": "boris-ngassa",
        "language": "medumba",
        "title": ("Medumba : saluer et accueillir", "Medumba: greeting and welcoming"),
        "description": (
            "Saluer un aîné, accueillir un visiteur et comprendre les titres utilisés à la "
            "chefferie.",
            "Greet an elder, welcome a visitor and understand the titles used at the chiefdom.",
        ),
        "level": "A1",
        "minutes": 10,
        "completed": None,
        "lessons": [
            ("Saluer un aîné", "Greeting an elder", 10),
            ("Accueillir un visiteur", "Welcoming a visitor", 9),
            ("Les titres à la chefferie", "Titles at the chiefdom", 12),
            ("Prendre congé", "Saying goodbye", 8),
        ],
    },
    {
        "id": "bassa-first-words",
        "teacher": "samuel-nlend",
        "language": "bassa",
        "title": ("Bassa : mes premiers mots", "Bassa: my first words"),
        "description": (
            "Les mots de la maison, de la famille et du repas, à répéter à voix haute.",
            "Words for home, family and meals, to repeat out loud.",
        ),
        "level": "A0 → A1",
        "minutes": 9,
        "completed": None,
        "lessons": [
            ("La maison", "The home", 9),
            ("La famille", "The family", 10),
            ("À table", "At the table", 8),
        ],
    },
    {
        "id": "tcf-canada-speaking",
        "teacher": "estelle-ngo-biyong",
        "language": "francais",
        "title": ("TCF Canada : l'expression orale", "TCF Canada: the speaking test"),
        "description": (
            "Les trois tâches de l'oral, avec un exemple commenté et une méthode pour chacune.",
            "The three speaking tasks, each with a worked example and a method.",
        ),
        "level": "B1 → B2",
        "minutes": 18,
        "completed": None,
        "lessons": [
            ("Tâche 1 : se présenter", "Task 1: introducing yourself", 16),
            ("Tâche 2 : poser des questions", "Task 2: asking questions", 18),
            ("Tâche 3 : défendre un point de vue", "Task 3: defending a point of view", 21),
            ("Gérer son temps", "Managing your time", 14),
        ],
    },
    {
        "id": "ielts-writing",
        "teacher": "kevin-tabi",
        "language": "anglais",
        "title": ("IELTS : l'épreuve écrite", "IELTS: the writing test"),
        "description": (
            "Décrire un graphique, construire un essai et relire avec méthode.",
            "Describe a chart, build an essay and proofread with a method.",
        ),
        "level": "B2",
        "minutes": 17,
        "completed": None,
        "lessons": [
            ("Task 1 : décrire un graphique", "Task 1: describing a chart", 17),
            ("Task 2 : le plan de l'essai", "Task 2: planning the essay", 19),
            ("Relier ses idées", "Linking your ideas", 15),
            ("Relire en cinq minutes", "Proofreading in five minutes", 11),
        ],
    },
    {
        "id": "german-a1",
        "teacher": "brice-fotso",
        "language": "allemand",
        "title": ("Allemand A1 : premiers pas", "German A1: first steps"),
        "description": (
            "Se présenter, épeler son nom et faire ses courses, au format du Goethe A1.",
            "Introduce yourself, spell your name and go shopping, in the Goethe A1 format.",
        ),
        "level": "A1",
        "minutes": 13,
        "completed": None,
        "lessons": [
            ("Sich vorstellen : se présenter", "Sich vorstellen: introducing yourself", 13),
            ("Épeler et compter", "Spelling and counting", 12),
            ("Faire ses courses", "Going shopping", 14),
            ("L'heure et les rendez-vous", "Time and appointments", 13),
        ],
    },
]


def _text(qid: str, prompt: Pair, options: list[tuple[str, str, str]], correct: str,
          why: Pair) -> dict:
    """A question that needs no recording, as a teacher writes one in the app."""
    return {
        "id": qid,
        "prompt_fr": prompt[0], "prompt_en": prompt[1],
        "instruction_fr": "", "instruction_en": "",
        "speaker": {}, "toneHint": {}, "clipLength": "",
        "options": [
            {"key": "ABCD"[i], "word": word, "tone_fr": "", "tone_en": "",
             "meaning_fr": fr, "meaning_en": en}
            for i, (word, fr, en) in enumerate(options)
        ],
        "correct": correct,
        "xp": 10,
        "successLabel_fr": "Bonne réponse !", "successLabel_en": "Correct!",
        "successHint_fr": "", "successHint_en": "",
        "fact": {"title_fr": "", "title_en": "", "body_fr": why[0], "body_en": why[1]},
    }


# Course id -> (title, questions). The Douala listening drill is in seed.py.
TEXT_QUIZZES: dict[str, tuple[Pair, list[dict]]] = {
    "ewondo-proverbs": (("Ewondo : les mots du village", "Ewondo: village words"), [
        _text("ew1", ("Quel mot sert à saluer ?", "Which word is a greeting?"),
              [("Mbolo", "", ""), ("Akiba", "", ""), ("Nnam", "", "")], "A",
              ("« Mbolo » s'emploie à toute heure.", "“Mbolo” works at any time of day.")),
        _text("ew2", ("Comment dit-on merci ?", "How do you say thank you?"),
              [("Mendim", "", ""), ("Akiba", "", ""), ("Mbolo", "", "")], "B",
              ("« Akiba » se répond souvent par un sourire.",
               "“Akiba” is often answered with a smile.")),
        _text("ew3", ("Que veut dire « nnam » ?", "What does “nnam” mean?"),
              [("Le marché", "", "The market"), ("La rivière", "", "The river"),
               ("Le village, le pays", "", "The village, the country")], "C",
              ("On l'entend dans presque tous les contes.", "You hear it in almost every tale.")),
        _text("ew4", ("Que veut dire « mendim » ?", "What does “mendim” mean?"),
              [("L'eau", "", "Water"), ("Le feu", "", "Fire"), ("Le repas", "", "The meal")], "A",
              ("La tortue du premier conte en cherche.",
               "The tortoise in the first tale is looking for some.")),
        _text("ew5", ("Quand dit-on « mbembe kiri » ?", "When do you say “mbembe kiri”?"),
              [("Le matin", "", "In the morning"), ("Avant de dormir", "", "Before sleeping"),
               ("À table", "", "At the table")], "A",
              ("C'est le bonjour du matin.", "It is the morning greeting.")),
    ]),
    "camfranglais-street": (("Camfranglais : tu piges ?", "Camfranglais: do you get it?"), [
        _text("cf1", ("Que veut dire « le mboa » ?", "What does “le mboa” mean?"),
              [("Le pays, la maison", "", "Home, the country"), ("Le travail", "", "Work"),
               ("La voiture", "", "The car")], "A",
              ("Rentrer au mboa, c'est rentrer au pays.", "Going back to the mboa is going home.")),
        _text("cf2", ("« Il a les nkap. » Il a…", "“Il a les nkap.” He has…"),
              [("De la chance", "", "Luck"), ("De l'argent", "", "Money"),
               ("Des amis", "", "Friends")], "B",
              ("« Nkap » vient des langues de l'Ouest.", "“Nkap” comes from western languages.")),
        _text("cf3", ("« On va tchop. » On va…", "“On va tchop.” We are going to…"),
              [("Danser", "", "Dance"), ("Dormir", "", "Sleep"), ("Manger", "", "Eat")], "C",
              ("« Tchop » vient du pidgin « chop ».", "“Tchop” comes from the Pidgin “chop”.")),
        _text("cf4", ("« Ça me wanda. »", "“Ça me wanda.”"),
              [("Ça m'étonne", "", "It amazes me"), ("Ça me fatigue", "", "It tires me"),
               ("Ça me plaît", "", "I like it")], "A",
              ("De l'anglais « wonder ».", "From the English “wonder”.")),
        _text("cf5", ("« J'ai waka jusqu'au carrefour. »", "“J'ai waka jusqu'au carrefour.”"),
              [("J'ai couru", "", "I ran"), ("J'ai marché", "", "I walked"),
               ("J'ai roulé", "", "I drove")], "B",
              ("De l'anglais « walk », passé par le pidgin.",
               "From the English “walk”, by way of Pidgin.")),
    ]),
    "ielts-writing": (("IELTS : les réflexes de l'écrit", "IELTS: writing habits"), [
        _text("ie1", ("Combien de mots au minimum pour la Task 2 ?",
                      "What is the minimum length for Task 2?"),
              [("150", "", ""), ("250", "", ""), ("400", "", "")], "B",
              ("La Task 1 en demande 150.", "Task 1 asks for 150.")),
        _text("ie2", ("Quel mot marque une opposition ?", "Which word marks a contrast?"),
              [("Moreover", "", ""), ("Therefore", "", ""), ("However", "", "")], "C",
              ("« Moreover » ajoute, « therefore » conclut.",
               "“Moreover” adds, “therefore” concludes.")),
        _text("ie3", ("Choisissez la phrase correcte.", "Choose the correct sentence."),
              [("The number of cars has increased.", "", ""),
               ("The number of cars have increased.", "", ""),
               ("The number of cars are increased.", "", "")], "A",
              ("« The number of » est suivi du singulier.",
               "“The number of” takes a singular verb.")),
        _text("ie4", ("Dans la Task 1, on doit surtout…", "In Task 1 you should mainly…"),
              [("Donner son avis", "", "Give your opinion"),
               ("Résumer les tendances", "", "Summarise the trends"),
               ("Raconter une histoire", "", "Tell a story")], "B",
              ("L'avis personnel se garde pour la Task 2.", "Keep your opinion for Task 2.")),
        _text("ie5", ("Quelle tâche compte le plus dans la note ?",
                      "Which task counts more towards the score?"),
              [("Task 1", "", ""), ("Task 2", "", ""), ("Les deux pareil", "", "Both the same")],
              "B",
              ("La Task 2 compte double : gardez-lui quarante minutes.",
               "Task 2 counts double: keep forty minutes for it.")),
    ]),
}
