import unicodedata
from collections.abc import Callable
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app import catalog
from app.api.deps import DbSession, OptionalUser, ReqLocale
from app.core.i18n import Locale, pick
from app.models import FavoriteTeacher
from app.models import Review as ReviewRow
from app.models import Teacher as TeacherRow
from app.schemas import Availability, DiscoveryFilter, Review, Skill, Teacher
from app.services import lessons as lesson_service

router = APIRouter(prefix="/teachers", tags=["teachers"])


_DAYS = {
    "fr": ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
    "en": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
}


def _availability(at: datetime | None, tz: str, locale: Locale) -> Availability:
    """The next free time in the viewer's zone, or plainly that there is none."""
    en = locale == "en"
    if at is None:
        label = "No free times at the moment" if en else "Aucun créneau pour le moment"
        return Availability(label=label, value="", note="", icon="event-busy")
    local = at.astimezone(ZoneInfo(tz))
    if local.date() == datetime.now(UTC).astimezone(ZoneInfo(tz)).date():
        day = "today" if en else "aujourd'hui"
    else:
        day = f"{_DAYS[locale][local.weekday()]} {local.day}"
    return Availability(
        label="Next available" if en else "Prochaine dispo",
        value=f"{day}, {local:%H:%M}",
        note="",
        icon="schedule",
    )


def to_teacher(row: TeacherRow, locale: Locale, next_at: datetime | None, tz: str | None) -> Teacher:
    """Row -> DTO. Note there is no rate field: see schemas.Teacher."""
    tags = row.tags_fr if locale == "fr" else row.tags_en
    skills = [
        Skill(label=s.get(f"label_{locale}", ""), level=s.get(f"level_{locale}", ""))
        for s in (row.skills or [])
    ]
    return Teacher(
        id=row.id,
        name=row.name,
        avatar=row.photo,
        headline=pick(row, "headline", locale),
        city=row.city,
        credential=pick(row, "credential", locale),
        badge=pick(row, "badge", locale),
        badgeIcon=row.badge_icon,
        rating=float(row.rating),
        reviews=row.reviews_count,
        skills=skills,
        tags=list(tags or []),
        availability=_availability(next_at, tz or row.user.timezone, locale),
        trial="",
        sampleLabel="Intro" if locale == "en" else "Intro",
        sampleIcon="play-arrow",
        introVideo=row.intro_video,
        languages=list(row.languages or []),
        bio=pick(row, "bio", locale),
    )


def _fold(text: str) -> str:
    """Lower case, no accents: "ghomala" finds "Ghomálá'"."""
    plain = unicodedata.normalize("NFKD", text.strip().casefold())
    return "".join(c for c in plain if not unicodedata.combining(c))


def _searchable(row: TeacherRow) -> str:
    names = [
        name
        for lang in catalog.LANGUAGES
        if lang["slug"] in (row.languages or [])
        for name in lang["name"]
    ]
    taught = [s.get(k, "") for s in (row.skills or []) for k in ("label_fr", "label_en")]
    return _fold(
        " ".join([row.name, row.headline_fr, row.headline_en, row.city, *names, *taught])
    )


_HERITAGE = set(catalog.HERITAGE_SLUGS)
_INTERNATIONAL = set(catalog.INTERNATIONAL_SLUGS)

# Filter id -> test on a teacher's language slugs.
_LANGUAGE_FILTERS: dict[str, Callable[[set[str]], bool]] = {
    "cameroonian": lambda langs: bool(langs & _HERITAGE),
    "bilingual": lambda langs: {"francais", "anglais"} <= langs,
    "exam": lambda langs: bool(langs & _INTERNATIONAL),
}

_FILTERS: list[tuple[str, str, str]] = [
    ("all", "Tout", "All"),
    ("cameroonian", "Langues camerounaises", "Cameroonian languages"),
    ("bilingual", "Bilingue (FR/EN)", "Bilingual (FR/EN)"),
    ("exam", "Examens & international", "Exams & international"),
    ("top", "Mieux notés", "Top rated"),
    ("saved", "Favoris", "Saved"),
]


@router.get("/filters", response_model=list[DiscoveryFilter])
def list_filters(locale: ReqLocale) -> list[DiscoveryFilter]:
    # Declared before /{teacher_id} so "filters" is not captured as an id.
    return [
        DiscoveryFilter(id=fid, label=fr if locale == "fr" else en) for fid, fr, en in _FILTERS
    ]


@router.get("", response_model=list[Teacher])
def list_teachers(
    db: DbSession,
    locale: ReqLocale,
    user: OptionalUser,
    q: str | None = Query(default=None, description="Free-text search"),
    filter: str | None = Query(default=None, description="Filter id, not a label"),
) -> list[Teacher]:
    stmt = select(TeacherRow).where(TeacherRow.is_listed)

    # Filters match on stable ids, never on translated labels, so switching
    # language never changes a result set.
    if filter == "top":
        stmt = stmt.where(TeacherRow.rating >= 4.95)
    elif filter == "saved":
        # Signed out, nothing is saved.
        saved = select(FavoriteTeacher.teacher_id).where(
            FavoriteTeacher.user_id == (user.id if user else "")
        )
        stmt = stmt.where(TeacherRow.id.in_(saved))

    stmt = stmt.order_by(TeacherRow.rating.desc())
    rows = list(db.execute(stmt).scalars())

    # Search and language filters run here rather than in SQL: the languages
    # taught are JSON, which Postgres and SQLite query differently, and the
    # published roster is small.
    if needle := _fold(q or ""):
        rows = [r for r in rows if needle in _searchable(r)]
    wanted = _LANGUAGE_FILTERS.get(filter or "")
    if wanted is not None:
        rows = [r for r in rows if wanted(set(r.languages or []))]
    free = lesson_service.next_free(db, rows)
    tz = user.timezone if user else None
    return [to_teacher(row, locale, free.get(row.id), tz) for row in rows]


@router.get("/{teacher_id}", response_model=Teacher)
def get_teacher(
    teacher_id: str, db: DbSession, locale: ReqLocale, user: OptionalUser
) -> Teacher:
    row = db.get(TeacherRow, teacher_id)
    # Teachers can always look at their own page, listed or not.
    if row is None or not (row.is_listed or (user and row.user_id == user.id)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")
    free = lesson_service.next_free(db, [row])
    return to_teacher(row, locale, free.get(row.id), user.timezone if user else None)


@router.get("/{teacher_id}/reviews", response_model=list[Review])
def list_reviews(teacher_id: str, db: DbSession, locale: ReqLocale) -> list[Review]:
    rows = (
        db.query(ReviewRow)
        .filter(ReviewRow.teacher_id == teacher_id, ReviewRow.is_published.is_(True))
        .order_by(ReviewRow.created_at.desc())
        .all()
    )
    return [
        Review(
            id=r.id,
            name=r.author_name,
            rating=r.rating,
            text=r.body,
            when=r.created_at.date().isoformat(),
        )
        for r in rows
    ]
