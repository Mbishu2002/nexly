/* The frame of a screen: safe areas, one scrolling column on the page margin,
 * and a pinned footer for the page's main action. */

import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBar } from "./AppBar";
import { Skeleton, type SkeletonShape } from "./Skeleton";
import { Button, Icon, IconButton, Txt } from "./ui";
import { api, useQuery, type QueryState } from "@/hooks/useApi";
import { errorKind, errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { border, colors, layout, radius, spacing } from "@/lib/theme";

export function Page({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={s.page} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The scrolling content. `tight` suits pages that are one list or one form.
 *  A new `resetKey` (a step, a question) starts again from the top. */
export function Body({ children, tight, resetKey }: { children: React.ReactNode; tight?: boolean; resetKey?: string | number }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      key={resetKey}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[s.body, tight && { gap: spacing.xl }, { paddingBottom: layout.scrollEnd + insets.bottom }]}
    >
      {children}
    </ScrollView>
  );
}

/** A page's main action, pinned to the bottom. */
export function Footer({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>{children}</View>;
}

/** The header of a top-level tab: the page's title and what sits beside it. */
export function TabHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <View style={s.tabHeader}>
      <Txt variant="title" style={{ flex: 1 }}>
        {title}
      </Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>{children}</View>
    </View>
  );
}

/** The way to the notification list, with a dot when something is new. */
export function Bell() {
  const { t } = useI18n();
  const router = useRouter();
  const me = useQuery((o) => api.getStudent(o), []);
  const n = me.data?.unreadNotifications ?? 0;
  const title = t("notifications", "title");
  return (
    <IconButton
      name="notifications"
      color={colors.onSurfaceVariant}
      label={n ? `${title} (${n})` : title}
      dot={n > 0}
      onPress={() => router.push("/notifications")}
      style={{ marginRight: -11 }}
    />
  );
}

/** Renders children once data has arrived, with one loading and error look.
 *  A failed refetch keeps the data already on screen. */
export function Loader<T>({
  query,
  children,
  bar = false,
  skeleton = "rows",
  page = false,
}: {
  query: QueryState<T>;
  children: (data: T) => React.ReactNode;
  /** For pages that draw their own header once loaded: a back bar, so there
   *  is a way out while loading and after a failure. */
  bar?: boolean;
  /** The placeholder that matches what is loading. */
  skeleton?: SkeletonShape;
  /** The loader stands in for a whole page body, gutters included. */
  page?: boolean;
}) {
  const { t, locale } = useI18n();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    const kind = errorKind(query.error);
    return (
      <>
        {bar ? <AppBar /> : null}
        <View style={s.center} accessibilityRole="alert">
          <Icon name={kind === "missing" ? "search-off" : kind === "offline" ? "wifi-off" : "error-outline"} size={30} color={colors.onSurfaceVariant} />
          <Txt muted center>
            {errorText(query.error, locale)}
          </Txt>
          {kind === "missing" ? null : <Button variant="text" label={t("common", "retry")} onPress={query.refetch} style={{ alignSelf: "center" }} />}
        </View>
      </>
    );
  }
  return (
    <>
      {bar ? <AppBar /> : null}
      <Skeleton shape={skeleton} page={page} />
    </>
  );
}

/** The FR/EN switch. Flipping it re-translates the chrome and refetches every
 *  open query, since locale is a query dependency. */
export function LocaleToggle() {
  const { locale, toggleLocale } = useI18n();
  return (
    <Pressable onPress={toggleLocale} style={s.toggle} hitSlop={10} accessibilityRole="button" accessibilityLabel="Français / English" accessibilityValue={{ text: locale === "fr" ? "Français" : "English" }}>
      {(["fr", "en"] as const).map((l) => {
        const on = locale === l;
        return (
          <View key={l} style={[s.segment, on && s.segmentOn]}>
            <Txt variant="micro" color={on ? colors.onSurface : colors.onSurfaceVariant}>
              {l.toUpperCase()}
            </Txt>
          </View>
        );
      })}
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  body: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: layout.section, flexGrow: 1 },
  footer: { gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
  tabHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.gutter, minHeight: 60 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xxl },
  toggle: { flexDirection: "row", backgroundColor: colors.surfaceContainer, borderRadius: radius.pill, padding: spacing.xxs },
  segment: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill },
  segmentOn: { backgroundColor: colors.surfaceContainerLowest },
});
