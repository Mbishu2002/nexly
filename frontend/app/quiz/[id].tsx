import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { ClipPlayer } from "@/components/ClipPlayer";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Button, Callout, Empty, Icon, ProgressBar, Success, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";
import type { Quiz as QuizData } from "@/lib/api/types";

/* The tone drill: listen, pick, check, next. */
export default function Quiz() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getQuiz(id, o), [id]);
  const [round, setRound] = useState(0);
  return (
    <Page>
      <Loader query={query} skeleton="detail" page bar>
        {(quiz) =>
          quiz.questions.length ? (
            <Drill key={round} quiz={quiz} onAgain={() => setRound(round + 1)} />
          ) : (
            <>
              <AppBar close fallback="/courses" />
              <Empty icon="headphones">{t("quiz", "empty")}</Empty>
            </>
          )
        }
      </Loader>
    </Page>
  );
}

function Drill({ quiz, onAgain }: { quiz: QuizData; onAgain: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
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
  };

  if (done) {
    return (
      <Success icon="check" title={t("quiz", "doneTitle")} body={t("quiz", hearts === quiz.hearts ? "donePerfect" : "doneBody")}>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.xxl }}>
          {[
            [`+${xp - quiz.startingXp} XP`, t("quiz", "xpGained")],
            [`${hearts}/${quiz.hearts}`, t("quiz", "heartsLeft")],
          ].map(([value, label]) => (
            <View key={label}>
              <Txt variant="title" center>
                {value}
              </Txt>
              <Txt variant="label" muted center>
                {label}
              </Txt>
            </View>
          ))}
        </View>
        <Button label={t("quiz", "backToLessons")} onPress={() => router.dismissTo("/lessons")} />
        <Button variant="text" label={t("quiz", "again")} onPress={onAgain} />
      </Success>
    );
  }

  const answer = q.options.find((o) => o.key === q.correct)?.word ?? "";
  return (
    <>
      <AppBar
        close
        fallback="/courses"
        trailing={
          <View style={s.score}>
            <Icon name="favorite" size={18} color={colors.error} label={t("quiz", "heartsLeft")} />
            <Txt variant="label" bold>
              {hearts}
            </Txt>
            <Txt variant="label" muted>
              {xp} XP
            </Txt>
          </View>
        }
      >
        <View style={{ flex: 1, marginHorizontal: spacing.sm }}>
          <ProgressBar value={(index + (checked ? 1 : 0)) / total} />
        </View>
      </AppBar>
      <Body tight resetKey={index}>
        <View style={{ gap: spacing.xs }}>
          <Txt variant="title">{q.prompt}</Txt>
          {q.instruction ? <Txt muted>{q.instruction}</Txt> : null}
        </View>
        {q.speaker.name ? <ClipPlayer key={q.id} assetId={q.audioAssetId} caption={[q.speaker.name, q.speaker.credential].filter(Boolean).join(" · ")} /> : null}
        <View style={{ gap: spacing.xs }}>
          <Txt variant="label" muted>
            {t("quiz", q.audioAssetId ? "pick" : "pickText")}
          </Txt>
          {q.options.map((o) => {
            const isPicked = picked === o.key;
            const right = checked && o.key === q.correct;
            const wrong = checked && isPicked && !right;
            return (
              <Pressable
                key={o.key}
                onPress={() => setPicked(o.key)}
                disabled={checked}
                accessibilityRole="radio"
                accessibilityState={{ checked: isPicked, disabled: checked }}
                style={({ pressed }) => [
                  s.answer,
                  pressed && { backgroundColor: colors.surfaceContainerLow },
                  isPicked && !checked && { backgroundColor: colors.primaryFixed },
                  right && { backgroundColor: colors.tertiarySoft },
                  wrong && { backgroundColor: colors.errorContainer },
                ]}
              >
                <View style={[s.key, isPicked && { backgroundColor: colors.primary }]}>
                  <Txt variant="label" bold color={isPicked ? colors.onPrimary : colors.onSurfaceVariant}>
                    {o.key}
                  </Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="subheading">{o.word}</Txt>
                  {o.tone || o.meaning ? (
                    <Txt variant="label" muted>
                      {[o.tone, o.meaning].filter(Boolean).join(" · ")}
                    </Txt>
                  ) : null}
                </View>
                {right ? <Icon name="check-circle" size={20} color={colors.tertiary} /> : wrong ? <Icon name="cancel" size={20} color={colors.error} /> : null}
              </Pressable>
            );
          })}
        </View>
        {checked && q.fact.body ? (
          <View style={{ gap: spacing.xs }}>
            <Txt variant="subheading">{q.fact.title || t("quiz", "explanation")}</Txt>
            <Txt muted>{q.fact.body}</Txt>
          </View>
        ) : null}
      </Body>
      <Footer>
        {checked ? (
          <>
            <Callout icon={correct ? "check-circle" : "error-outline"} tone={correct ? "good" : "error"}>
              {correct ? `${q.successLabel}. +${q.xp} XP` : `${t("quiz", "wrong")}. ${t("quiz", "wrongHint")} ${q.correct}: ${answer}`}
            </Callout>
            <Button full label={t("quiz", last ? "finish" : "next")} onPress={advance} />
          </>
        ) : (
          <Button full label={t("quiz", "check")} disabled={!picked} onPress={check} />
        )}
      </Footer>
    </>
  );
}

const s = StyleSheet.create({
  score: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  answer: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: layout.rowY, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md },
  key: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainer },
});
