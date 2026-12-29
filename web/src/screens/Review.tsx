import { useState } from "react";
import { dateWords } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, Chip, ErrorNote, Footer, Icon, Loader, RadioGroup, Success, Switch } from "../components/ui";
import { api } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

/* After the lesson: stars, what stood out, a public comment. */
export default function Review({ params }: ScreenProps) {
  const { id } = params;
  const { t, fill, locale } = useI18n();
  const query = useQuery((o) => api.getSessionSummary(id, o), [id]);
  const [rating, setRating] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [showProfile, setShowProfile] = useState(true);
  const send = useMutation(api.submitReview);
  const [sent, setSent] = useState(false);
  const ratings = t("review", "ratings") as readonly string[];
  const toggle = (hid: string) => setPicked((p) => (p.includes(hid) ? p.filter((x) => x !== hid) : [...p, hid]));

  if (sent) {
    return (
      <Success icon={<Icon name="star" size={36} />} title={t("review", "thanksTitle")} body={t("review", "thanksBody")}>
        <Button label={t("review", "bookNext")} to={query.data ? `/book/${query.data.teacherId}` : "/discover"} />
        <Button variant="link" label={t("review", "home")} to="/lessons" />
      </Success>
    );
  }

  return (
    <div className="screen screen-narrow">
      <AppBar close title="" fallback="/lessons" />
      <Loader query={query} skeleton="detail" page>
        {(session) => (
          <>
            <div className="content">
              <header className="stack">
                <h1 className="t-title">{t("review", "heading")}</h1>
                <div className="row gap-lg">
                  <Avatar name={session.teacher} uri={session.avatar ?? undefined} size={56} />
                  <span className="grow">
                    <span className="t-subheading block">{session.teacher}</span>
                    <span className="t-label muted">
                      {session.subject} · {dateWords(session.when, locale)}
                    </span>
                  </span>
                </div>
              </header>

              <div>
                <RadioGroup className="stars" label={t("review", "question")}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={fill(t("review", "starsLabel"), { n })} onClick={() => setRating(n)}>
                      <Icon name={n <= rating ? "star" : "star-border"} size={40} color={n <= rating ? "var(--secondary-container)" : "var(--outline)"} />
                    </button>
                  ))}
                </RadioGroup>
                <p className="t-label muted">{rating ? ratings[rating] : t("review", "pickStars")}</p>
              </div>

              <section>
                <h2 className="t-heading mb-md">{t("review", "highlights")}</h2>
                <div className="row-wrap gap-sm">
                  {session.highlights.map((h) => (
                    <Chip key={h.id} label={h.label} selected={picked.includes(h.id)} onClick={() => toggle(h.id)} />
                  ))}
                </div>
              </section>

              <div className="stack">
                <label className="field">
                  <span className="t-heading">{t("review", "comment")}</span>
                  <textarea className="textarea" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("review", "commentPlaceholder")} />
                </label>
                <div className="row gap-lg">
                  <span className="grow">
                    <span className="t-body block">{t("review", "showProfile")}</span>
                    <span className="t-label muted">{t("review", "showProfileHint")}</span>
                  </span>
                  <Switch checked={showProfile} onChange={setShowProfile} label={t("review", "showProfile")} />
                </div>
              </div>
            </div>
            <Footer>
              {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
              <Button
                full
                label={t("review", "submit")}
                busy={send.pending}
                disabled={rating === 0}
                onClick={async () => {
                  if (await send.run({ sessionId: session.id, rating, highlights: picked, comment, showProfile })) setSent(true);
                }}
              />
              <Button variant="link" className="quiet" label={t("review", "reportIssue")} to={`/report/${session.id}`} />
            </Footer>
          </>
        )}
      </Loader>
    </div>
  );
}
