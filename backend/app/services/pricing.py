"""Every price, and what a teacher earns from it. All amounts in XAF.

PLACEHOLDERS: no price has been decided yet. Change them here and nowhere
else. Served to the website only; the mobile app never shows a price.
"""

from __future__ import annotations

from app.core.config import settings
from app.models import LedgerEntry, Lesson

# Lesson packages. The trial can be bought once per account.
TRIAL = "trial"
PACKAGES: dict[str, dict] = {
    TRIAL: {"amount_xaf": 2000, "credits": 1},
    "pack5": {"amount_xaf": 30000, "credits": 5},
    "pack10": {"amount_xaf": 55000, "credits": 10},
}

# What a new teacher earns for a full lesson until an admin sets their rate.
DEFAULT_RATE_XAF = 5000

# Each learner who attends a group session earns the teacher this share of
# a normal lesson.
GROUP_SEAT_PERCENT = 60


def earning(lesson: Lesson, gross_xaf: int) -> LedgerEntry:
    """What the teacher is owed for `gross_xaf`, less the platform fee. Held
    until `settle_ledger` releases it."""
    fee = gross_xaf * settings.platform_fee_bps // 10_000
    return LedgerEntry(
        lesson_id=lesson.id,
        teacher_id=lesson.teacher_id,
        gross_xaf=gross_xaf,
        platform_fee_xaf=fee,
        teacher_payable_xaf=gross_xaf - fee,
        state="held",
    )


def lesson_gross(rate_xaf: int, lesson_type: str) -> int:
    """A trial pays from the trial's own price, never above the teacher's rate."""
    return min(rate_xaf, PACKAGES[TRIAL]["amount_xaf"]) if lesson_type == TRIAL else rate_xaf


def group_seat_gross(rate_xaf: int) -> int:
    return rate_xaf * GROUP_SEAT_PERCENT // 100
