from collections import Counter

from fastapi import APIRouter, HTTPException, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.catalog import t
from app.models import Teacher
from app.schemas import Language, Level, Motivation, Onboarding, OnboardingIn

router = APIRouter(tags=["onboarding"])


@router.get("/onboarding", response_model=Onboarding)
def get_onboarding(db: DbSession, locale: ReqLocale) -> Onboarding:
    """Catalogue the first-run flow needs. Public: it runs before sign-in."""
    # Real counts of published teachers per language, never a marketing number.
    tutors = Counter(
        slug
        for (langs,) in db.query(Teacher.languages).filter(Teacher.is_listed)
        for slug in set(langs or [])
    )
    return Onboarding(
        languages=[
            Language(
                slug=lang["slug"],
                name=t(lang["name"], locale),
                region=t(lang["region"], locale),
                kind=lang["kind"],
                tutors=tutors[lang["slug"]],
                blurb=t(lang["blurb"], locale),
                icon=lang["icon"],
                popular=lang["popular"],
            )
            for lang in catalog.LANGUAGES
        ],
        motivations=[
            Motivation(id=mid, label=t(label, locale)) for mid, label in catalog.MOTIVATIONS
        ],
        levels=[
            Level(code=code, label=t(label, locale), hint=t(hint, locale))
            for code, label, hint in catalog.LEVELS
        ],
    )


@router.post("/me/onboarding", status_code=status.HTTP_204_NO_CONTENT)
def save_onboarding(body: OnboardingIn, db: DbSession, user: CurrentUser) -> None:
    """Persist the first-run choices: the language to learn, why, and the
    self-assessed level. Re-running onboarding adds a language rather than
    replacing the ones already chosen."""
    slugs = {lang["slug"] for lang in catalog.LANGUAGES}
    goal_ids = {mid for mid, _ in catalog.MOTIVATIONS}
    level_codes = {code for code, _, _ in catalog.LEVELS}

    if body.language not in slugs:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown language")
    if body.level not in level_codes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown level")
    unknown = set(body.goals) - goal_ids
    if unknown:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown goal")

    languages = list(user.learning_languages or [])
    if body.language not in languages:
        languages.append(body.language)
    # Reassign: JSON columns do not track in-place mutation.
    user.learning_languages = languages
    # Adding a language later asks for no reasons: keep the first ones.
    if body.goals:
        user.goals = sorted(set(body.goals))
    user.level = body.level
    db.commit()
