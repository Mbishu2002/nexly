import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { VideoFrame } from "@/components/AssetVideo";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Empty, ErrorNote, Icon, IconButton, Rating, Row, Section, Stars, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useOpenChat } from "@/hooks/useOpenChat";
import { longDate, shortDate } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, layout, spacing } from "@/lib/theme";

export default function TeacherPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, fill, locale } = useI18n();
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const reviewsQuery = useQuery((o) => api.listReviews(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const favorites = useQuery(() => api.listFavorites());
  const chat = useOpenChat();
  const [allReviews, setAllReviews] = useState(false);

  // Optimistic: the heart flips at once and flips back if the save fails.
  const [favorite, setFavorite] = useState(false);
  useEffect(() => {
    if (favorites.data) setFavorite(favorites.data.includes(id));
  }, [favorites.data, id]);
  const toggleFavorite = async () => {
    const next = !favorite;
    setFavorite(next);
    try {
      await (next ? api.saveFavorite(id) : api.removeFavorite(id));
    } catch {
      setFavorite(!next);
    }
  };

  // The next three real openings; each opens booking with that time chosen.
  const slots = (daysQuery.data ?? []).flatMap((d) => d.slots.map((slot) => ({ date: d.date, slot }))).slice(0, 3);

  return (
    <Page>
      <AppBar
        fallback="/discover"
        trailing={
          <IconButton
            name={favorite ? "favorite" : "favorite-border"}
            color={favorite ? colors.error : colors.onSurfaceVariant}
            selected={favorite}
            label={t("teacher", favorite ? "unsave" : "save")}
            onPress={toggleFavorite}
            style={{ marginRight: -11 }}
          />
        }
      />
      <Loader query={teacherQuery} skeleton="detail" page>
        {(teacher) =>
          !teacher ? (
            <Empty icon="person-off">{t("teacher", "notFound")}</Empty>
          ) : (
            <>
              <Body>
                <View style={s.head}>
                  <Avatar name={teacher.name} uri={teacher.avatar} size={80} />
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <Txt variant="title">
                      {teacher.name} <Icon name="verified" size={20} color={colors.primary} label={t("common", "verified")} />
                    </Txt>
                    <Txt>{teacher.headline}</Txt>
                    <Txt variant="label" muted>
                      {[teacher.city, teacher.credential].filter(Boolean).join(" · ")}
                    </Txt>
                    {teacher.reviews ? <Rating value={teacher.rating} count={teacher.reviews} /> : null}
                  </View>
                </View>

                {teacher.introVideo ? <VideoFrame url={teacher.introVideo} /> : null}

                <Section title={t("teacher", "nextTimes")} action={slots.length ? <Button variant="text" label={t("teacher", "allTimes")} to={`/book/${id}`} /> : null}>
                  {daysQuery.data && !slots.length ? (
                    <Txt variant="label" muted>
                      {t("booking", "noSlots")}
                    </Txt>
                  ) : null}
                  {slots.map((x) => (
                    <Row
                      key={x.date + x.slot}
                      to={`/book/${id}?date=${x.date}&slot=${x.slot}`}
                      title={<Txt>{shortDate(x.date, locale)}</Txt>}
                      trailing={
                        <Txt bold color={colors.primary}>
                          {x.slot}
                        </Txt>
                      }
                    />
                  ))}
                </Section>

                {teacher.skills.length ? (
                  <Section title={t("teacher", "languagesTaught")}>
                    <View style={{ gap: spacing.sm }}>
                      {teacher.skills.map((sk) => (
                        <Txt key={sk.label}>
                          {sk.label} <Txt muted>· {sk.level}</Txt>
                        </Txt>
                      ))}
                      {teacher.tags.length ? (
                        <Txt variant="label" muted>
                          {teacher.tags.join(" · ")}
                        </Txt>
                      ) : null}
                    </View>
                  </Section>
                ) : null}

                <Section title={t("teacher", "reviewsTitle")}>
                  <Loader query={reviewsQuery}>
                    {(reviews) => (
                      <View style={{ gap: spacing.xl }}>
                        {reviews.length === 0 ? (
                          <Txt variant="label" muted>
                            {t("teacher", "noReviews")}
                          </Txt>
                        ) : null}
                        {(allReviews ? reviews : reviews.slice(0, 2)).map((r) => (
                          <View key={r.id} style={{ gap: spacing.xs }}>
                            <View style={s.review}>
                              <Txt variant="subheading" numberOfLines={1} style={{ flexShrink: 1 }}>
                                {r.name}
                              </Txt>
                              <Stars value={r.rating} />
                              <Txt variant="label" muted style={{ marginLeft: "auto" }}>
                                {longDate(r.when, locale)}
                              </Txt>
                            </View>
                            <Txt>{r.text}</Txt>
                          </View>
                        ))}
                        {reviews.length > 2 && !allReviews ? (
                          <Button variant="text" label={fill(t("teacher", "allReviews"), { n: reviews.length })} onPress={() => setAllReviews(true)} />
                        ) : null}
                      </View>
                    )}
                  </Loader>
                </Section>
              </Body>
              <Footer>
                {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <Button full style={{ flex: 1 }} label={t("teacher", "bookCta")} onPress={() => router.push(`/book/${id}`)} />
                  <IconButton name="chat-bubble-outline" color={colors.primary} label={t("common", "message")} disabled={chat.busy} onPress={() => chat.open(id)} />
                </View>
              </Footer>
            </>
          )
        }
      </Loader>
    </Page>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  review: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: layout.controlHeightSm / 2 },
});
