import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Chip, ErrorNote, Field, Icon, Row, Section, Success, SwitchRow, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { dateWords } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { colors, layout, spacing } from "@/lib/theme";

/* After the lesson: stars, what stood out, a public comment. */
export default function Review() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, fill, locale } = useI18n();
  const router = useRouter();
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
      <Success icon="star" title={t("review", "thanksTitle")} body={t("review", "thanksBody")}>
        <Button label={t("review", "bookNext")} onPress={() => router.replace(query.data ? `/book/${query.data.teacherId}` : "/discover")} />
        <Button variant="text" label={t("review", "home")} onPress={() => router.dismissTo("/lessons")} />
      </Success>
    );
  }

  return (
    <Page>
      <AppBar close fallback="/lessons" />
      <Loader query={query} skeleton="detail" page>
        {(session) => (
          <>
            <Body>
              <View style={{ gap: spacing.md }}>
                <Txt variant="title">{t("review", "heading")}</Txt>
                <Row lead={<Avatar name={session.teacher} uri={session.avatar} size={layout.lead} />} title={session.teacher} meta={`${session.subject} · ${dateWords(session.when, locale)}`} />
              </View>
              <View style={{ gap: spacing.xs }}>
                <View style={s.stars} accessibilityRole="radiogroup" accessibilityLabel={t("review", "question")}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: rating === n }} accessibilityLabel={fill(t("review", "starsLabel"), { n })} onPress={() => setRating(n)} style={s.star}>
                      <Icon name={n <= rating ? "star" : "star-border"} size={40} color={n <= rating ? colors.secondaryContainer : colors.outline} />
                    </Pressable>
                  ))}
                </View>
                <Txt variant="label" muted>
                  {rating ? ratings[rating] : t("review", "pickStars")}
                </Txt>
              </View>
              <Section title={t("review", "highlights")}>
                <View style={s.chips}>
                  {session.highlights.map((h) => (
                    <Chip key={h.id} label={h.label} selected={picked.includes(h.id)} onPress={() => toggle(h.id)} />
                  ))}
                </View>
              </Section>
              <View style={{ gap: spacing.lg }}>
                <Field label={t("review", "comment")} multiline value={comment} onChangeText={setComment} placeholder={t("review", "commentPlaceholder")} />
                <SwitchRow title={t("review", "showProfile")} hint={t("review", "showProfileHint")} checked={showProfile} onChange={setShowProfile} />
              </View>
              <Button variant="text" tone="quiet" label={t("review", "reportIssue")} to={`/report/${session.id}`} />
            </Body>
            <Footer>
              {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
              <Button
                full
                label={t("review", "submit")}
                busy={send.pending}
                disabled={rating === 0}
                onPress={async () => {
                  if (await send.run({ sessionId: session.id, rating, highlights: picked, comment, showProfile })) setSent(true);
                }}
              />
            </Footer>
          </>
        )}
      </Loader>
    </Page>
  );
}

const s = StyleSheet.create({
  stars: { flexDirection: "row", marginLeft: -spacing.xs },
  star: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
