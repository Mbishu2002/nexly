"""Monthly earnings statements as PDF.

The app opens the PDF in the system browser, which cannot send the bearer
token. So the authenticated route hands out a short-lived signed link, and the
public route serves the file to whoever holds that link. The link token has a
`purpose` claim and no `sub`, so it can never be used as a login token, and a
login token is never accepted here.
"""

from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import Response
from jose import JWTError, jwt

from app.api.deps import CurrentTeacher, DbSession
from app.core.config import settings
from app.core.security import ALGORITHM
from app.models import LedgerEntry, Payout, Teacher
from app.schemas import StatementLink
from app.services.pdf import text_pdf

router = APIRouter(tags=["teacher"])

LINK_TTL_SECONDS = 300
_PURPOSE = "earnings_statement"


def _month_bounds(month: str) -> tuple[datetime, datetime]:
    try:
        first = date.fromisoformat(f"{month}-01")
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Month must be YYYY-MM") from exc
    nxt = date(first.year + (first.month == 12), first.month % 12 + 1, 1)
    return (
        datetime(first.year, first.month, 1, tzinfo=UTC),
        datetime(nxt.year, nxt.month, 1, tzinfo=UTC),
    )


@router.post("/me/teacher/statement", response_model=StatementLink)
def statement_link(
    request: Request,
    teacher: CurrentTeacher,
    month: str = Query(default="", description="YYYY-MM; defaults to the current month"),
) -> StatementLink:
    month = month or datetime.now(UTC).strftime("%Y-%m")
    _month_bounds(month)  # validate before signing
    token = jwt.encode(
        {
            "purpose": _PURPOSE,
            "tid": teacher.id,
            "month": month,
            "exp": datetime.now(UTC) + timedelta(seconds=LINK_TTL_SECONDS),
        },
        settings.secret_key,
        algorithm=ALGORITHM,
    )
    url = str(request.url_for("statement_pdf", token=token))
    return StatementLink(url=url, expiresIn=LINK_TTL_SECONDS)


@router.get("/statements/{token}", name="statement_pdf", include_in_schema=False)
def statement_pdf(token: str, db: DbSession) -> Response:
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Link expired") from exc
    if claims.get("purpose") != _PURPOSE or "sub" in claims:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Link expired")

    teacher = db.get(Teacher, claims.get("tid", ""))
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Link expired")
    month = claims["month"]
    start, end = _month_bounds(month)

    entries = (
        db.query(LedgerEntry)
        .filter(
            LedgerEntry.teacher_id == teacher.id,
            LedgerEntry.created_at >= start,
            LedgerEntry.created_at < end,
        )
        .order_by(LedgerEntry.created_at)
        .all()
    )
    payouts = (
        db.query(Payout)
        .filter(Payout.teacher_id == teacher.id, Payout.created_at >= start, Payout.created_at < end)
        .order_by(Payout.created_at)
        .all()
    )

    def xaf(n: int) -> str:
        return f"{n:,}".replace(",", " ") + " FCFA"

    lines: list[str] = [
        "Nexly - Relevé de gains / Earnings statement",
        "",
        f"Enseignant / Teacher: {teacher.name}",
        f"Période / Period: {month}",
        f"Émis le / Issued: {datetime.now(UTC).date().isoformat()}",
        "",
        "Séances / Sessions",
        f"{'Date':<12}{'Brut/Gross':>16}{'Frais/Fee':>14}{'Net':>16}  État/State",
    ]
    for e in entries:
        lines.append(
            f"{e.created_at.date().isoformat():<12}{xaf(e.gross_xaf):>16}"
            f"{xaf(e.platform_fee_xaf):>14}{xaf(e.teacher_payable_xaf):>16}  {e.state}"
        )
    if not entries:
        lines.append("  (aucune / none)")
    lines += [
        "",
        f"Total brut / gross:      {xaf(sum(e.gross_xaf for e in entries))}",
        f"Frais Nexly / fees:      {xaf(sum(e.platform_fee_xaf for e in entries))}",
        f"Total net:               {xaf(sum(e.teacher_payable_xaf for e in entries))}",
        "",
        "Retraits / Payouts",
    ]
    for p in payouts:
        lines.append(
            f"{p.created_at.date().isoformat():<12}{xaf(p.amount_xaf):>16}  {p.destination}  {p.status}"
        )
    if not payouts:
        lines.append("  (aucun / none)")

    pdf = text_pdf(lines)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="nexly-statement-{month}.pdf"',
            "Cache-Control": "no-store",
        },
    )
