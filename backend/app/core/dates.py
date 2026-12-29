"""Dates as people say them, in their language and time zone."""

from datetime import datetime
from zoneinfo import ZoneInfo

from app.core.i18n import Locale


def humanise_date(when: datetime, tz: str, locale: Locale) -> str:
    """'Today' / 'Thursday 25 Sept', in the viewer's own timezone."""
    local = when.astimezone(ZoneInfo(tz))
    today = datetime.now(ZoneInfo(tz)).date()
    delta = (local.date() - today).days

    if delta == 0:
        return "Aujourd'hui" if locale == "fr" else "Today"
    if delta == 1:
        return "Demain" if locale == "fr" else "Tomorrow"

    if locale == "fr":
        days = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
        months = [
            "janv.", "févr.", "mars", "avr.", "mai", "juin",
            "juil.", "août", "sept.", "oct.", "nov.", "déc.",
        ]
        return f"{days[local.weekday()].capitalize()} {local.day} {months[local.month - 1]}"

    # Build this by hand rather than with "%-d": that is a glibc extension and
    # raises ValueError on Windows.
    return f"{local.strftime('%A')} {local.day} {local.strftime('%b')}"
