import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Button, Card, Chip, Icon, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout } from "@/lib/theme";

/* Small-group classes. Joining spends one Pass credit, which the backend
 * checks; this screen never shows a price (plan §6). */
export default function GroupsScreen() {
  const { t, fill } = useI18n();
  const query = useQuery((o) => api.listGroupSessions(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);

  const toggle = async (id: string, joined: boolean) => {
    setBusy(id);
    setError(null);
    try {
      await (joined ? api.leaveGroupSession(id) : api.joinGroupSession(id));
      query.refetch();
    } catch (e) {
      setError({ id, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("groups", "title")} />
      <Loader query={query}>
        {(list) => (
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
            <Txt variant="body" color={colors.onSurfaceVariant}>
              {t("groups", "lead")}
            </Txt>

            {list.length === 0 ? (
              <View style={s.empty}>
                <Icon name="groups" size={28} color={colors.onSurfaceVariant} />
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {t("groups", "empty")}
                </Txt>
              </View>
            ) : null}

            {list.map((g) => {
              const full = g.seatsLeft <= 0 && !g.joined;
              return (
                <Card key={g.id} style={{ gap: spacing.md }}>
                  <View style={s.top}>
                    <View style={s.icon}>
                      <Icon name="groups" size={22} color={colors.tertiary} />
                    </View>
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                      <Txt variant="subheading" numberOfLines={2}>
                        {g.topic}
                      </Txt>
                      <Txt variant="label" color={colors.onSurfaceVariant}>
                        {g.teacher} · {g.duration} {t("groups", "minutes")}
                      </Txt>
                    </View>
                    {g.joined ? (
                      <Chip label={t("groups", "joined")} tone="tertiary" icon="check" />
                    ) : full ? (
                      <Chip label={t("groups", "full")} />
                    ) : null}
                  </View>

                  <View style={s.when}>
                    <Icon name="event" size={16} color={colors.primary} />
                    <Txt variant="label" style={{ fontWeight: "700" }}>
                      {g.date} · {g.time}
                    </Txt>
                    <Txt variant="caption" color={colors.onSurfaceVariant} style={{ flex: 1 }}>
                      ({g.tz})
                    </Txt>
                    <Txt variant="micro" color={colors.onSurfaceVariant}>
                      {fill(t("groups", "seats"), { n: g.seatsLeft })}
                    </Txt>
                  </View>

                  {error?.id === g.id ? (
                    <Txt variant="label" color={colors.error}>
                      {error.message}
                    </Txt>
                  ) : null}

                  <Button
                    full
                    variant={g.joined ? "outlined" : "filled"}
                    icon={g.joined ? "logout" : "add"}
                    label={g.joined ? t("groups", "leave") : t("groups", "join")}
                    disabled={full || busy === g.id}
                    onPress={() => toggle(g.id, g.joined)}
                  />
                </Card>
              );
            })}
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.block },
  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxxl },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.tertiaryFixed,
    alignItems: "center",
    justifyContent: "center",
  },
  when: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.primaryFixed,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
