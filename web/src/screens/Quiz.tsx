import { useState } from "react";
import { ClipPlayer } from "../components/ClipPlayer";
import { AppBar, Button, Callout, Empty, Footer, Icon, Loader, Success } from "../components/ui";
import { api, type Quiz as QuizData } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

/* The tone drill: listen, pick, check, next. */
export default function Quiz({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getQuiz(id, o), [id]);
  const [round, setRound] = useState(0);
  const bar = <AppBar close title="" fallback="/courses" />;
  return (
    <div className="screen screen-narrow">
      <Loader query={query} skeleton="detail" page bar={bar}>
        {(quiz) =>
          quiz.questions.length ? (
            <Drill key={round} quiz={quiz} onAgain={() => setRound(round + 1)} />
          ) : (
            <>
              {bar}
              <Empty icon="headphones">{t("quiz", "empty")}</Empty>
            </>
          )
        }
      </Loader>
    </div>
  );
}

function Drill({ quiz, onAgain }: { quiz: QuizData; onAgain: () => void }) {
  const { t, fill } = useI18n();
  const total = quiz.questions.length;
  const [index, setIndex] = useState(Math.min(quiz.startIndex, total - 1));
  const [hearts, setHearts] = useState(quiz.hearts);
  const [xp, setXp] = useState(quiz.startingXp);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(false);
  const q = quiz.questions[index];
  const correct = picked === q.correct;
  const last = index === total - 1;

  const check = () => {
    setChecked(true);
    if (correct) setXp(xp + q.xp);
    else setHearts(Math.max(0, hearts - 1));
  };
  const advance = async () => {
    if (last) {
      await api.submitQuizResult({ quizId: quiz.id, xp, hearts }).catch(() => {});
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setPicked(null);
    setChecked(false);
    window.scrollTo(0, 0);
  };

  if (done) {
    return (
      <Success icon={<Icon name="check" size={40} />} title={t("quiz", "doneTitle")} body={t("quiz", hearts === quiz.hearts ? "donePerfect" : "doneBody")}>
        <div className="stats justify-center">
          <div>
            <span className="t-title num block">+{xp - quiz.startingXp} XP</span>
            <span className="t-label muted">{t("quiz", "xpGained")}</span>
          </div>
          <div>
            <span className="t-title num block">
              {hearts}/{quiz.hearts}
            </span>
            <span className="t-label muted">{t("quiz", "heartsLeft")}</span>
          </div>
        </div>
        <Button label={t("quiz", "backToLessons")} to="/lessons" />
        <Button variant="link" label={t("quiz", "again")} onClick={onAgain} />
      </Success>
    );
  }

  const answer = q.options.find((o) => o.key === q.correct)?.word ?? "";
  return (
    <>
      <header className="appbar gap-lg">
        <button type="button" className="icon-btn" onClick={() => back("/courses")} aria-label={t("common", "close")}>
          <Icon name="close" />
        </button>
        <div className="track grow" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index + 1} aria-label={fill(t("quiz", "progress"), { n: index + 1, total })}>
          <div className="fill" style={{ width: `${((index + (checked ? 1 : 0)) / total) * 100}%` }} />
        </div>
        <span className="row gap-xs t-label semibold num" aria-label={`${t("quiz", "heartsLeft")}: ${hearts}`}>
          <Icon name="favorite" size={18} color="var(--error)" />
          {hearts}
        </span>
        <span className="t-label muted num">{xp} XP</span>
      </header>

      <div className="content content-tight">
        <div className="stack-sm">
          <h1 className="t-title">{q.prompt}</h1>
          {q.instruction ? <p className="t-body muted">{q.instruction}</p> : null}
        </div>

        {q.speaker.name ? <ClipPlayer key={q.id} assetId={q.audioAssetId} caption={[q.speaker.name, q.speaker.credential].filter(Boolean).join(" · ")} /> : null}

        <fieldset className="plain-fieldset">
          <legend className="t-label muted mb-sm">{t("quiz", q.audioAssetId ? "pick" : "pickText")}</legend>
          <div className="options answers">
            {q.options.map((o) => {
              const isPicked = picked === o.key;
              const right = checked && o.key === q.correct;
              const wrong = checked && isPicked && !right;
              return (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={isPicked}
                  disabled={checked}
                  className={`choice${isPicked && !checked ? " on" : ""}${right ? " right" : wrong ? " wrong" : ""}`}
                  onClick={() => setPicked(o.key)}
                >
                  <span className={`choice-key${isPicked ? " picked" : ""}`} aria-hidden="true">
                    {o.key}
                  </span>
                  <span className="grow">
                    <span className="t-subheading block">{o.word}</span>
                    {o.tone || o.meaning ? <span className="t-label muted">{[o.tone, o.meaning].filter(Boolean).join(" · ")}</span> : null}
                  </span>
                  {right ? <Icon name="check-circle" size={20} color="var(--tertiary)" /> : wrong ? <Icon name="cancel" size={20} color="var(--error)" /> : null}
                </button>
              );
            })}
          </div>
        </fieldset>

        {checked && q.fact.body ? (
          <div className="stack-sm">
            <h2 className="t-subheading">{q.fact.title || t("quiz", "explanation")}</h2>
            <p className="t-body muted">{q.fact.body}</p>
          </div>
        ) : null}
      </div>

      <Footer>
        {checked ? (
          <>
            <Callout icon={correct ? "check-circle" : "error-outline"} tone={correct ? "good" : "error"}>
              {correct ? `${q.successLabel}. +${q.xp} XP` : `${t("quiz", "wrong")}. ${t("quiz", "wrongHint")} ${q.correct}: ${answer}`}
            </Callout>
            <Button full label={t("quiz", last ? "finish" : "next")} onClick={advance} />
          </>
        ) : (
          <Button full label={t("quiz", "check")} disabled={!picked} onClick={check} />
        )}
      </Footer>
    </>
  );
}
