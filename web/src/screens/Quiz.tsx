import { useEffect, useState } from "react";
import { ClipPlayer } from "../components/ClipPlayer";
import { Avatar, Button, Card, Chip, Icon, Loader, Success } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

const SPEEDS = ["0.75x", "1.0x", "1.25x"];

/* The tone drill: listen, pick, check, next. */
export default function Quiz({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getQuiz(id, o), [id]);
  const [index, setIndex] = useState<number | null>(null);
  const [hearts, setHearts] = useState<number | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [speed, setSpeed] = useState("1.0x");
  const [done, setDone] = useState(false);
  const quiz = query.data;

  // Seed progress from the server once, then track it locally.
  useEffect(() => {
    if (quiz && index === null) {
      setIndex(quiz.startIndex);
      setHearts(quiz.hearts);
      setXp(quiz.startingXp);
    }
  }, [quiz, index]);

  return (
    <div className="screen screen-narrow">
      <Loader query={query}>
        {(data) => {
          if (index === null || hearts === null || xp === null) return null;
          const q = data.questions[index];
          if (!q) return null;
          const correct = picked === q.correct;
          const last = index === data.questions.length - 1;

          const check = () => {
            setChecked(true);
            if (picked === q.correct) setXp(xp + q.xp);
            else setHearts(Math.max(0, hearts - 1));
          };
          const advance = async () => {
            if (last) {
              await api.submitQuizResult({ quizId: data.id, xp, hearts }).catch(() => {});
              setDone(true);
              return;
            }
            setIndex(index + 1);
            setPicked(null);
            setChecked(false);
          };

          if (done) {
            const perfect = hearts === data.hearts;
            return (
              <Success icon={<span aria-hidden="true">{perfect ? "🏆" : "🎧"}</span>} tone="primary" title={t("quiz", "doneTitle")} body={perfect ? t("quiz", "donePerfect") : t("quiz", "doneBody")}>
                <div className="stat-row">
                  <div className="stat">
                    <Icon name="bolt" size={19} color="var(--secondary)" />
                    <span className="t-heading">+{xp - data.startingXp} XP</span>
                    <span className="t-caption muted">{t("quiz", "xpGained")}</span>
                  </div>
                  <div className="stat">
                    <Icon name="favorite" size={19} color="var(--error)" />
                    <span className="t-heading">
                      {hearts} / {data.hearts}
                    </span>
                    <span className="t-caption muted">{t("quiz", "heartsLeft")}</span>
                  </div>
                </div>
                <Button full label={t("quiz", "backToLessons")} icon="calendar-month" to="/lessons" />
                <Button
                  full
                  variant="text"
                  label={t("quiz", "again")}
                  onClick={() => {
                    setIndex(0);
                    setHearts(data.hearts);
                    setXp(data.startingXp);
                    setPicked(null);
                    setChecked(false);
                    setDone(false);
                  }}
                />
              </Success>
            );
          }

          return (
            <>
              <header className="appbar" style={{ flexDirection: "column", alignItems: "stretch", gap: 8, paddingBottom: 12 }}>
                <div className="row" style={{ minHeight: 48 }}>
                  <button type="button" className="icon-btn" onClick={() => back("/lessons")} aria-label={t("common", "close")}>
                    <Icon name="close" />
                  </button>
                  <span className="row grow" style={{ color: "var(--error)", gap: 4 }} aria-label={`${t("quiz", "heartsLeft")}: ${hearts}`}>
                    <Icon name="favorite" size={17} />
                    <span className="t-subheading">{hearts}</span>
                  </span>
                  <Chip label={`${xp} XP`} tone="secondary" icon="bolt" />
                </div>
                <div className="row t-micro muted" style={{ justifyContent: "space-between" }}>
                  <span>{data.title}</span>
                  <span className="regular">
                    {t("quiz", "question")} {index + 1} {t("quiz", "of")} {data.questions.length}
                  </span>
                </div>
                <div className="track">
                  <div className="fill" style={{ width: `${((index + 1) / data.questions.length) * 100}%` }} />
                </div>
              </header>

              <div className="content content-tight">
                <div className="stack-sm">
                  <h1 className="t-title">{q.prompt}</h1>
                  <p className="t-caption muted">{q.instruction}</p>
                </div>

                <Card className="row" >
                  <Avatar name={q.speaker.name} size={42} />
                  <span className="grow">
                    <span className="t-label" style={{ display: "block", fontWeight: 600 }}>{q.speaker.name}</span>
                    <span className="t-caption muted">{q.speaker.credential}</span>
                  </span>
                  <button type="button" className="chip chip-primary chip-btn" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}`}>
                    <Icon name="speed" size={14} />
                    {speed}
                  </button>
                </Card>

                {q.toneHint.high || q.toneHint.low ? (
                  <div className="row-wrap">
                    {q.toneHint.high ? <Chip label={q.toneHint.high} tone="primary" icon="arrow-upward" /> : null}
                    {q.toneHint.low ? <Chip label={q.toneHint.low} icon="arrow-downward" /> : null}
                  </div>
                ) : null}

                <ClipPlayer
                  assetId={q.audioAssetId}
                  rate={parseFloat(speed)}
                  title={t("quiz", "listen")}
                  hint={t("quiz", "listenHint")}
                  unavailable={t("quiz", "noAudio")}
                  trailing={q.audioAssetId ? q.clipLength : undefined}
                />

                <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
                  <legend className="t-subheading" style={{ marginBottom: 8 }}>{t("quiz", "pick")}</legend>
                  {q.options.map((o) => {
                    const isPicked = picked === o.key;
                    const isAnswer = o.key === q.correct;
                    const right = checked && isAnswer;
                    const wrong = checked && isPicked && !isAnswer;
                    return (
                      <button
                        key={o.key}
                        type="button"
                        aria-pressed={isPicked}
                        disabled={checked}
                        className={`choice${isPicked && !checked ? " on" : ""}`}
                        style={right ? { borderColor: "var(--tertiary)", background: "var(--tertiary-fixed)" } : wrong ? { borderColor: "var(--error)", background: "var(--error-container)" } : undefined}
                        onClick={() => setPicked(o.key)}
                      >
                        <span className="tile tile-sm" style={{ borderRadius: "50%", width: 30, height: 30, ...(isPicked || right ? { background: right ? "var(--tertiary)" : wrong ? "var(--error)" : "var(--primary)", color: "var(--on-primary)" } : { color: "var(--on-surface-variant)" }) }}>
                          <span className="t-micro">{o.key}</span>
                        </span>
                        <span className="grow">
                          <span className="row">
                            <span className="t-subheading">{o.word}</span>
                            <Chip label={o.tone} />
                          </span>
                          <span className="t-caption muted">{o.meaning}</span>
                        </span>
                        {right ? <Icon name="check-circle" size={20} color="var(--tertiary)" /> : wrong ? <Icon name="cancel" size={20} color="var(--error)" /> : null}
                      </button>
                    );
                  })}
                </fieldset>

                {checked && (q.fact.title || q.fact.body) ? (
                  <Card className="stack" flat>
                    <span className="row" style={{ color: "var(--on-secondary-fixed)" }}>
                      <Icon name="lightbulb" size={17} />
                      <span className="t-subheading grow">{q.fact.title || t("quiz", "explanation")}</span>
                    </span>
                    <p className="t-caption" style={{ color: "var(--on-secondary-fixed-variant)" }}>{q.fact.body}</p>
                  </Card>
                ) : null}
              </div>

              <div className="footer-bar">
                <div className="footer-inner">
                  {checked ? (
                    <div
                      className="band"
                      role="status"
                      style={{ background: correct ? "var(--tertiary-fixed)" : "var(--error-container)", color: correct ? "var(--on-tertiary-fixed)" : "var(--on-error-container)", padding: 12 }}
                    >
                      <Icon name={correct ? "verified" : "error-outline"} size={20} />
                      <span className="grow">
                        <span className="t-subheading" style={{ display: "block" }}>{correct ? q.successLabel : t("quiz", "wrong")}</span>
                        <span className="t-caption">
                          {correct ? q.successHint : `${t("quiz", "wrongHint")} ${q.correct} — ${q.options.find((o) => o.key === q.correct)?.word ?? ""}`}
                        </span>
                      </span>
                      {correct ? <Chip label={`+${q.xp} XP`} tone="secondary" /> : null}
                    </div>
                  ) : null}
                  {checked ? (
                    <Button full icon="arrow-forward" label={last ? t("quiz", "finish") : `${t("quiz", "nextQuestion")} ${index + 2}`} onClick={advance} />
                  ) : (
                    <Button full label={t("quiz", "check")} disabled={!picked} onClick={check} />
                  )}
                </div>
              </div>
            </>
          );
        }}
      </Loader>
    </div>
  );
}
