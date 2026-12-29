"""What people are told about: one entry per kind of notification.

`emit` stores the facts next to the change that caused them, in the same
transaction, so there is never a notification about something that did not
happen. `render` writes the sentence when it is read. The worker's
`deliver_notifications` sends the push and the email.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from html import escape
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dates import humanise_date
from app.core.i18n import Locale
from app.models import Lesson, Notification, User

Pair = tuple[str, str]


@dataclass(frozen=True)
class Kind:
    icon: str
    title: Pair
    body: Pair
    # What opening it shows: "lesson" | "group" | "schedule" | "earnings"
    # | "application" | "teacher" | "pass" | "learners"
    target: str
    email: bool = False


# {person} {topic} {when} {amount} {note} {count} come from the row's data.
KINDS: dict[str, Kind] = {
    # To the learner
    "booking_confirmed": Kind(
        "event-available", ("Leçon confirmée", "Lesson confirmed"),
        ("{topic} avec {person}, {when}.", "{topic} with {person}, {when}."), "lesson", True),
    "booking_accepted": Kind(
        "event-available", ("Demande acceptée", "Request accepted"),
        ("{person} vous attend {when}.", "{person} will see you {when}."), "lesson", True),
    "booking_declined": Kind(
        "event-busy", ("Demande refusée", "Request declined"),
        ("{person} n'est pas disponible {when}. Votre crédit vous a été rendu.",
         "{person} can't make it {when}. Your credit is back."), "lesson", True),
    "booking_expired": Kind(
        "event-busy", ("Demande sans réponse", "Request not answered"),
        ("{person} n'a pas répondu à temps. Votre crédit vous a été rendu.",
         "{person} didn't answer in time. Your credit is back."), "lesson", True),
    "cancelled_by_teacher": Kind(
        "event-busy", ("Leçon annulée", "Lesson cancelled"),
        ("{person} a annulé {topic}, {when}. Votre crédit vous a été rendu.",
         "{person} cancelled {topic}, {when}. Your credit is back."), "lesson", True),
    "group_cancelled": Kind(
        "event-busy", ("Séance de groupe annulée", "Group session cancelled"),
        ("{topic}, {when}, n'aura pas lieu. Votre crédit vous a été rendu.",
         "{topic}, {when}, won't take place. Your credit is back."), "group", True),
    "credits_added": Kind(
        "style", ("Crédits ajoutés", "Credits added"),
        ("Crédits ajoutés à votre Pass : {count}.", "Credits added to your Pass: {count}."),
        "pass"),
    # To the teacher
    "booking_new": Kind(
        "event-available", ("Nouvelle réservation", "New booking"),
        ("{person} a réservé {when}.", "{person} booked {when}."), "schedule", True),
    "booking_request": Kind(
        "schedule", ("Demande de réservation", "Booking request"),
        ("{person} demande {when}. Répondez avant le début.",
         "{person} asked for {when}. Answer before it starts."), "schedule", True),
    "cancelled_by_learner": Kind(
        "event-busy", ("Leçon annulée", "Lesson cancelled"),
        ("{person} a annulé la leçon prévue {when}.",
         "{person} cancelled the lesson planned {when}."), "schedule", True),
    "booking_moved": Kind(
        "edit-calendar", ("Leçon déplacée", "Lesson moved"),
        ("{person} a déplacé sa leçon : {when}.", "{person} moved their lesson to {when}."),
        "schedule", True),
    "group_joined": Kind(
        "group", ("Nouvelle inscription", "New sign-up"),
        ("{person} participe à {topic}, {when}.", "{person} joined {topic}, {when}."), "group"),
    "review_new": Kind(
        "star", ("Nouvel avis", "New review"),
        ("{person} vous a donné {count} sur 5.", "{person} gave you {count} out of 5."),
        "teacher"),
    "payout_paid": Kind(
        "payments", ("Retrait envoyé", "Withdrawal sent"),
        ("{amount} FCFA sont en route vers le {note}.",
         "{amount} FCFA are on their way to {note}."),
        "earnings"),
    "payout_failed": Kind(
        "error", ("Retrait échoué", "Withdrawal failed"),
        ("{amount} FCFA sont revenus dans votre solde. Vérifiez votre compte de retrait.",
         "{amount} FCFA are back in your balance. Check your payout account."), "earnings"),
    "application_approved": Kind(
        "verified", ("Candidature acceptée", "You're approved"),
        ("Bienvenue ! Ouvrez vos premiers créneaux pour recevoir des réservations.",
         "Welcome! Open your first times so learners can book you."), "schedule", True),
    "application_rejected": Kind(
        "error", ("Candidature à revoir", "Application not approved"),
        ("{note}", "{note}"), "application", True),
}

# Where each target opens on the website, for the link in emails.
_WEB = {
    "lesson": "/lesson/{id}", "group": "/groups/{id}", "schedule": "/schedule",
    "earnings": "/earnings", "application": "/apply", "teacher": "/teacher/{id}",
    "pass": "/profile",
}


def emit(
    db: Session, user_id: str | None, kind: str, *, delivered: bool = False, **data: object
) -> None:
    """Add a notification. Does not commit. `delivered` skips the push and
    email, for callers that send their own."""
    assert kind in KINDS, kind
    if user_id is None:
        return
    db.add(
        Notification(
            user_id=user_id,
            kind=kind,
            data={k: v for k, v in data.items() if v is not None},
            delivered_at=datetime.now(UTC) if delivered else None,
        )
    )


def about(lesson: Lesson) -> dict:
    """The facts of a lesson, for `emit(..., **about(lesson))`."""
    return {
        "id": lesson.id,
        "topic_fr": lesson.topic_fr,
        "topic_en": lesson.topic_en,
        "at": lesson.starts_at.isoformat(),
    }


@dataclass(frozen=True)
class Rendered:
    icon: str
    title: str
    body: str
    target: str
    target_id: str


def render(row: Notification, locale: Locale, tz: str) -> Rendered:
    kind = KINDS[row.kind]
    data = row.data or {}
    when = ""
    if data.get("at"):
        at = datetime.fromisoformat(data["at"])
        day, clock = humanise_date(at, tz, locale), at.astimezone(ZoneInfo(tz)).strftime("%H:%M")
        # Mid-sentence, so the day name loses its capital in French.
        when = f"{day[0].lower() + day[1:]} à {clock}" if locale == "fr" else f"{day} at {clock}"
    index = 0 if locale == "fr" else 1
    amount = f"{data.get('amount', 0):,}".replace(",", " " if locale == "fr" else ",")
    body = kind.body[index].format(
        person=data.get("person", ""), topic=data.get(f"topic_{locale}", ""), when=when,
        amount=amount, note=data.get("note", ""), count=data.get("count", ""),
    )
    return Rendered(kind.icon, kind.title[index], body, kind.target, data.get("id", ""))


def email_html(user: User, shown: Rendered, locale: Locale) -> str:
    path = _WEB.get(shown.target, "/notifications").replace("{id}", shown.target_id)
    link = f"{settings.web_base_url.rstrip('/')}{path}"
    hello, open_ = ("Bonjour", "Ouvrir Nexly") if locale == "fr" else ("Hi", "Open Nexly")
    return (
        f"<p>{hello} {escape(user.name)},</p><p>{escape(shown.body)}</p>"
        f'<p><a href="{link}">{open_}</a></p>'
    )
