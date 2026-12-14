import { useState } from "react";
import { AppBar, Avatar, Button, Card, Chip, ErrorNote, Icon, Loader, Success, Switch } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

/* After the lesson: rate it, pick highlights, leave a comment. */
export default function Review({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getSessionSummary(id, o), [id]);
  const [rating, setRating] = useState(5);
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [showProfile, setShowProfile] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const ratings = t("review", "ratings") as readonly string[];
  const toggle = (hid: string) => setPicked((p) => (p.includes(hid) ? p.filter((x) => x !== hid) : [...p, hid]));

  if (sent) {
    return (
      <Success icon={<Icon name="rate-review" size={36} />} tone="primary" title={t("review", "thanksTitle")} body={t("review", "thanksBody")}>
        <Button full label={t("review", "bookNext")} icon="calendar-today" to={query.data ? `/book/${query.data.teacherId}` : "/discover"} />
        <Button full variant="text" label={t("review", "home")} to="/discover" />
      </Success>
    );
  }

  return (
    <div className="screen screen-narrow">
      <AppBar close title={t("review", "title")} fallback="/discover" />
      <Loader query={query}>
        {(session) => (
          <>
            <div className="content">
              <Card className="stack tint-primary" >
                <div className="stack-sm center" style={{ alignItems: "center" }}>
                  <span style={{ fontSize: 34 }} aria-hidden="true">🎓</span>
                  <h1 className="t-title">{t("review", "doneTitle")}</h1>
                  <p className="t-caption" style={{ color: "var(--primary-fixed)" }}>
                    {session.duration} min • {session.subject}
                  </p>
                  <p className="row t-caption" style={{ color: "var(--primary-fixed-dim)" }}>
                    <Icon name="schedule" size={14} />
                    {session.when}
                  </p>
                </div>
              </Card>

              <Card className="row" >
                <Avatar name={session.teacher} size={50} />
                <span className="grow">
                  <span className="row">
                    <span className="t-subheading clamp1">{session.teacher}</span>
                    <Icon name="verified" size={15} color="var(--primary)" />
                  </span>
                  <span className="t-caption muted">{session.credential}</span>
                </span>
              </Card>

              <fieldset className="stack" style={{ border: 0, margin: 0, padding: 0, alignItems: "center" }}>
                <legend className="t-heading center" style={{ width: "100%", marginBottom: 8 }}>{t("review", "question")}</legend>
                <div className="row" role="radiogroup" aria-label={t("review", "question")}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}`} className="icon-btn" style={{ width: 48, height: 48 }} onClick={() => setRating(n)}>
                      <Icon name={n <= rating ? "star" : "star-border"} size={38} color={n <= rating ? "var(--secondary-container)" : "var(--outline-variant)"} />
                    </button>
                  ))}
                </div>
                <p className="t-subheading" style={{ color: "var(--secondary)" }}>{ratings[rating]}</p>
              </fieldset>

              <section className="stack">
                <h2 className="t-subheading">{t("review", "highlights")}</h2>
                <div className="row-wrap">
                  {session.highlights.map((h) => (
                    <Chip key={h.id} label={h.label} selected={picked.includes(h.id)} onClick={() => toggle(h.id)} />
                  ))}
                </div>
              </section>

              <section className="stack">
                <label className="t-subheading" htmlFor="review-comment">{t("review", "comment")}</label>
                <textarea id="review-comment" className="textarea" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("review", "commentPlaceholder")} />
                <div className="row" style={{ gap: 12 }}>
                  <span className="grow">
                    <span className="t-label" style={{ display: "block" }}>{t("review", "showProfile")}</span>
                    <span className="t-caption muted">{t("review", "showProfileHint")}</span>
                  </span>
                  <Switch checked={showProfile} onChange={setShowProfile} label={t("review", "showProfile")} />
                </div>
              </section>

              <Card className="stack tint-tertiary" flat>
                <span className="row" style={{ color: "var(--on-tertiary-fixed)" }}>
                  <Icon name="calendar-month" size={18} />
                  <span className="t-subheading grow">{t("review", "nextStep")}</span>
                  <Chip label={`${session.remainingSessions} ${t("review", "remaining")}`} tone="tertiary" />
                </span>
                <p className="t-caption" style={{ color: "var(--on-tertiary-fixed-variant)" }}>{t("review", "nextBody")}</p>
              </Card>

              <Button variant="text" full label={t("review", "reportIssue")} icon="flag" to={`/report/${session.id}`} />
            </div>

            <div className="footer-bar">
              <div className="footer-inner">
                {error ? <ErrorNote>{error}</ErrorNote> : null}
                <Button
                  full
                  label={t("review", "submit")}
                  icon="arrow-forward"
                  busy={busy}
                  disabled={rating === 0}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await api.submitReview({ sessionId: session.id, rating, highlights: picked, comment, showProfile });
                      setSent(true);
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <Button full variant="text" label={t("review", "skipHome")} onClick={() => navigate("/discover", { replace: true })} />
              </div>
            </div>
          </>
        )}
      </Loader>
    </div>
  );
}
