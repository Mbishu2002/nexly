import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Body, Loader, Page, TabHeader } from "./Screen";
import { Avatar, Empty, Txt } from "./ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";

/** The Messages tab, the same in the learner's space and the teacher's. */
export function MessagesScreen({ header }: { header?: React.ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const query = useQuery((o) => api.listThreads(o));
  return (
    <Page>
      {header ?? <TabHeader title={t("messages", "title")} />}
      <Body>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="forum">{t("messages", "empty")}</Empty>
            ) : (
              <View>
                {list.map((x) => (
                  <Pressable key={x.id} onPress={() => router.push(`/chat/${x.id}`)} accessibilityRole="link" style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surfaceContainerLow }]}>
                    <Avatar name={x.name} uri={x.avatar} size={52} />
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                      <View style={s.line}>
                        <Txt variant="subheading" bold={Boolean(x.unread)} numberOfLines={1} style={{ flex: 1 }}>
                          {x.name}
                        </Txt>
                        <Txt variant="caption" bold={Boolean(x.unread)} color={x.unread ? colors.primary : colors.onSurfaceVariant}>
                          {x.time}
                        </Txt>
                      </View>
                      <View style={s.line}>
                        <Txt variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
                          {x.preview}
                        </Txt>
                        {x.unread ? (
                          <View style={s.badge}>
                            <Txt variant="micro" color={colors.onError}>
                              {x.unread}
                            </Txt>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
            )
          }
        </Loader>
      </Body>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: layout.rowY, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.error },
});
