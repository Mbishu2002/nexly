import { useEffect, useState } from "react";
import { ClipPlayer } from "../components/ClipPlayer";
import { Avatar, Button, Chip, Icon, Loader, Success } from "../components/ui";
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
              <header className="appbar onboarding-head">
                <div className="row min-h-control">
                  <button type="button" className="icon-btn" onClick={() => back("/lessons")} aria-label={t("common", "close")}>
                    <Icon name="close" />
                  </button>
                  <span className="row grow gap-xs c-error" aria-label={`${t("quiz", "heartsLeft")}: ${hearts}`}>
                    <Icon name="favorite" size={17} />
                    <span className="t-subheading">{hearts}</span>
                  </span>
                  <Chip label={`${xp} XP`} tone="secondary" icon="bolt" />
                </div>
                <div className="row t-micro muted between">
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

                <div className="row gap-md">
                  <Avatar name={q.speaker.name} size={42} />
                  <span className="grow">
                    <span className="t-label block semibold">{q.speaker.name}</span>
                    <span className="t-caption muted">{q.speaker.credential}</span>
                  </span>
                  <button type="button" className="chip chip-primary chip-btn" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}`}>
                    <Icon name="speed" size={14} />
                    {speed}
                  </button>
                </div>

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

                <fieldset className="plain-fieldset">
                  <legend className="t-subheading mb-sm">{t("quiz", "pick")}</legend>
                  <div className="options">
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
                        className={`choice${isPicked && !checked ? " on" : ""}${right ? " right" : wrong ? " wrong" : ""}`}
                        onClick={() => setPicked(o.key)}
                      >
                        <span className={`choice-key${isPicked ? " picked" : ""}`} aria-hidden="true">{o.key}</span>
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
                  </div>
                </fieldset>

                {checked && (q.fact.title || q.fact.body) ? (
                  <div className="well well-secondary">
                    <span className="row gap-sm">
                      <Icon name="lightbulb" size={17} />
                      <span className="t-subheading grow">{q.fact.title || t("quiz", "explanation")}</span>
                    </span>
                    <p className="t-caption">{q.fact.body}</p>
                  </div>
                ) : null}
              </div>

              <div className="footer-bar">
                <div className="footer-inner">
                  {checked ? (
                    <div className={`well row gap-md ${correct ? "well-tertiary" : "well-error"}`} role="status">
                      <Icon name={correct ? "verified" : "error-outline"} size={20} />
                      <span className="grow">
                        <span className="t-subheading block">{correct ? q.successLabel : t("quiz", "wrong")}</span>
                        <span className="t-caption">
                          {correct ? q.successHint : `${t("quiz", "wrongHint")} ${q.correct}: ${q.options.find((o) => o.key === q.correct)?.word ?? ""}`}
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
