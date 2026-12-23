import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Card, Chip, Icon, Rating, SectionHeader, Txt } from "@/components/ui";
import { Loader } from "@/components/Screen";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

export default function TeacherProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useI18n();

  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const reviewsQuery = useQuery((o) => api.listReviews(id, o), [id]);
  const favorites = useQuery(() => api.listFavorites(), []);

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

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <Loader query={teacherQuery}>
        {(teacher) => {
          if (!teacher) {
            return (
              <View style={s.missing}>
                <Icon name="person-off" size={32} color={colors.onSurfaceVariant} />
                <Txt variant="body" color={colors.onSurfaceVariant}>
                  {t("teacher", "notFound")}
                </Txt>
                <Button variant="outlined" label={t("common", "back")} onPress={() => router.back()} />
              </View>
            );
          }

          return (
            <>
              <View style={s.appbar}>
                <Pressable hitSlop={8} onPress={() => router.back()}>
                  <Icon name="arrow-back" size={22} />
                </Pressable>
                <Txt variant="heading" numberOfLines={1} style={{ flex: 1 }}>
                  {teacher.name}
                </Txt>
                <Pressable
                  hitSlop={8}
                  onPress={toggleFavorite}
                  accessibilityLabel={t("teacher", favorite ? "unsave" : "save")}
                >
                  <Icon
                    name={favorite ? "favorite" : "favorite-border"}
                    size={22}
                    color={favorite ? colors.error : colors.onSurfaceVariant}
                  />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
                <View style={s.hero}>
                  <Avatar name={teacher.name} uri={teacher.avatar} size={84} />
                  <View style={s.nameRow}>
                    <Txt variant="title">{teacher.name}</Txt>
                    <Icon name="verified" size={18} color={colors.primary} />
                  </View>
                  <Txt variant="label" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
                    {teacher.headline}
                  </Txt>
                  <Txt variant="caption" color={colors.onSurfaceVariant}>
                    {teacher.credential}
                  </Txt>
                  <View style={s.heroMeta}>
                    <Rating value={teacher.rating} count={teacher.reviews} />
                    <Txt variant="label" color={colors.onSurfaceVariant}>
                      · {teacher.city}
                    </Txt>
                  </View>
                  <View style={s.tags}>
                    {teacher.tags.map((tag) => (
                      <Chip key={tag} label={tag} tone="primary" />
                    ))}
                  </View>
                </View>

                <Card style={s.video}>
                  <View style={s.play}>
                    <Icon name="play-arrow" size={26} color={colors.onPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="subheading">{t("teacher", "videoTitle")}</Txt>
                    <Txt variant="caption" color={colors.onSurfaceVariant}>
                      {teacher.sampleLabel}
                    </Txt>
                  </View>
                  <Icon name={teacher.sampleIcon} size={20} color={colors.onSurfaceVariant} />
                </Card>

                <View>
                  <SectionHeader title={t("teacher", "languagesTaught")} />
                  <View style={{ gap: spacing.sm }}>
                    {teacher.skills.map((sk) => (
                      <View key={sk.label} style={s.skillRow}>
                        <Icon name="record-voice-over" size={18} color={colors.primary} />
                        <Txt variant="body" style={{ flex: 1 }}>
                          {sk.label}
                        </Txt>
                        <Chip label={sk.level} tone="tertiary" />
                      </View>
                    ))}
                  </View>
                </View>

                <Card style={s.availability}>
                  <View style={s.availRow}>
                    <Icon name={teacher.availability.icon} size={18} color={colors.tertiary} />
                    <Txt variant="label" color={colors.onSurfaceVariant}>
                      {teacher.availability.label}
                    </Txt>
                  </View>
                  <Txt variant="heading">{teacher.availability.value}</Txt>
                  {teacher.availability.note ? (
                    <Txt variant="caption" color={colors.onSurfaceVariant}>
                      {teacher.availability.note}
                    </Txt>
                  ) : null}
                  <Chip label={teacher.trial} tone="secondary" icon="bolt" />
                </Card>

                <View>
                  <SectionHeader
                    title={t("teacher", "reviewsTitle")}
                    trailing={`${teacher.reviews} ${t("teacher", "reviewsTotal")}`}
                  />
                  <Loader query={reviewsQuery}>
                    {(reviews) => (
                      <View style={{ gap: spacing.md }}>
                        {reviews.map((r) => (
                          <Card key={r.id} style={{ gap: spacing.sm }}>
                            <View style={s.reviewTop}>
                              <Avatar name={r.name} size={36} />
                              <View style={{ flex: 1 }}>
                                <Txt variant="subheading">{r.name}</Txt>
                                <Txt
                                  variant="caption"
                                  color={colors.onSurfaceVariant}
                                >
                                  {r.when}
                                </Txt>
                              </View>
                              <View style={s.stars}>
                                {Array.from({ length: r.rating }).map((_, i) => (
                                  <Icon key={i} name="star" size={13} color={colors.secondaryContainer} />
                                ))}
                              </View>
                            </View>
                            <Txt
                              variant="caption"
                              color={colors.onSurfaceVariant}
                             
                            >
                              {r.text}
                            </Txt>
                          </Card>
                        ))}
                      </View>
                    )}
                  </Loader>
                </View>
              </ScrollView>

              <SafeAreaView edges={["bottom"]} style={s.footer}>
                <View style={s.footerInner}>
                  <Button
                    variant="outlined"
                    label={t("common", "message")}
                    icon="chat-bubble-outline"
                    style={{ flex: 1 }}
                    onPress={() => router.push("/messages")}
                  />
                  <Button
                    label={t("teacher", "bookCta")}
                    icon="calendar-today"
                    style={{ flex: 1.4 }}
                    onPress={() => router.push(`/book/${teacher.id}`)}
                  />
                </View>
              </SafeAreaView>
            </>
          );
        }}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  appbar: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  scroll: { padding: layout.gutter, paddingBottom: layout.footerClearance, gap: layout.section },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },

  hero: { alignItems: "center", gap: spacing.sm },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  heroMeta: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xxs },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: "center", marginTop: spacing.xxs },

  video: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  play: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  skillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },

  availability: { gap: spacing.sm, backgroundColor: colors.tertiaryFixed, borderColor: colors.tertiaryFixedDim },
  availRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },

  reviewTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stars: { flexDirection: "row", gap: spacing.xxs },

  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: border.hairline,
    borderTopColor: colors.outlineVariant,
  },
  footerInner: { flexDirection: "row", gap: spacing.md, paddingHorizontal: layout.gutter, paddingTop: spacing.md },
});
