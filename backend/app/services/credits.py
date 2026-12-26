"""Pass credits: the only place a balance goes up or down for a lesson.

Both moves are single UPDATEs evaluated by the database. Reading the balance
into Python and writing it back lets two parallel requests spend one credit,
or overwrite a payment's grant.

Neither commits: the caller's transaction covers the credit and whatever it
paid for, together.
"""

from __future__ import annotations

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import User


def spend(db: Session, user: User) -> bool:
    """Take one credit. False, and no change, when there is none."""
    result = db.execute(
        update(User)
        .where(User.id == user.id, User.pass_credits >= 1)
        .values(pass_credits=User.pass_credits - 1)
        .execution_options(synchronize_session=False)
    )
    db.refresh(user, ["pass_credits"])
    return result.rowcount == 1


def refund(db: Session, user: User) -> None:
    db.execute(
        update(User)
        .where(User.id == user.id)
        .values(pass_credits=User.pass_credits + 1)
        .execution_options(synchronize_session=False)
    )
    db.refresh(user, ["pass_credits"])
