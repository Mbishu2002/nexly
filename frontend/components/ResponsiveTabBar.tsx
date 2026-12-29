/* Navigation that follows the screen size.
 *
 * Phones (and narrow browser windows) keep the bottom tab bar. On the web at
 * `WIDE` and up the same tabs move into a top bar: the logo on the left, and
 * on the right one combined button -- the user's avatar with a hamburger
 * beside it -- that opens a menu of the tabs. Same routes, same screens;
 * only where the navigation sits changes. */

import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/build/react-navigation/bottom-tabs";
import Logo from "./Logo";
import { Avatar, Icon, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { border, colors, layout, radius, spacing } from "@/lib/theme";

/** Width (px) from which the web layout switches to the top bar. */
export const WIDE = 900;
/** The widest the content column gets on a large screen. */
export const CONTENT_MAX = 1120;

export function useWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= WIDE;
}

/** Screen style that centres a phone-designed screen on a wide window. */
export function useCentered(): ViewStyle | undefined {
  const wide = useWide();
  return wide ? { width: "100%", maxWidth: CONTENT_MAX, alignSelf: "center" } : undefined;
}

/** react-native-web adds `hovered` to the Pressable state; native types omit it. */
const isHovered = (st: object) => Boolean((st as { hovered?: boolean }).hovered);

export type Who = { name: string; avatar?: string } | undefined;

export function ResponsiveTabBar({ who, ...props }: BottomTabBarProps & { who: Who }) {
  const wide = useWide();
  if (!wide) return <PhoneBar {...props} />;
  return <TopBar {...props} who={who} />;
}

/** The bottom bar: icon over label, the open tab marked by a pill. */
function PhoneBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    // Android draws edge to edge, so the bar grows by the gesture inset.
    <View style={[s.phoneBar, { paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const { title, tabBarIcon, tabBarBadge } = descriptors[route.key].options;
        const focused = state.index === index;
        const color = focused ? colors.primary : colors.onSurfaceVariant;
        return (
          <Pressable
            key={route.key}
            style={s.phoneTab}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={`${title ?? route.name}${tabBarBadge ? ` (${tabBarBadge})` : ""}`}
            onPress={() => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            }}
          >
            <View style={[s.phonePill, focused && { backgroundColor: colors.primaryFixed }]}>
              {tabBarIcon?.({ focused, color, size: 22 })}
              {tabBarBadge !== undefined ? (
                <View style={s.phoneBadge}>
                  <Txt variant="micro" color={colors.onError}>
                    {String(tabBarBadge)}
                  </Txt>
                </View>
              ) : null}
            </View>
            <Txt variant="micro" color={color} numberOfLines={1}>
              {String(title ?? route.name)}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function TopBar({ state, descriptors, navigation, who }: BottomTabBarProps & { who: Who }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  // Escape closes the menu, as on any web dropdown.
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const go = (index: number) => {
    const route = state.routes[index];
    setOpen(false);
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (state.index !== index && !event.defaultPrevented) navigation.navigate(route.name, route.params);
  };

  const current = descriptors[state.routes[state.index].key].options;
  const anyBadge = state.routes.some((r) => descriptors[r.key].options.tabBarBadge !== undefined);

  return (
    <View style={s.bar} accessibilityRole="header">
      <View style={s.inner}>
        <Pressable style={s.brand} onPress={() => go(0)} accessibilityRole="link" accessibilityLabel="Nexly">
          <Logo size={30} />
          <Txt variant="heading" style={s.wordmark}>
            <Txt variant="heading" style={[s.wordmark, { color: colors.secondaryContainer }]}>N</Txt>exly
          </Txt>
        </Pressable>

        <Txt variant="subheading" color={colors.onSurfaceVariant} style={s.title} numberOfLines={1}>
          {String(current.title ?? "")}
        </Txt>

        <View>
          <Pressable
            onPress={() => setOpen((v) => !v)}
            style={(st) => [s.menuButton, (isHovered(st) || open) && s.menuButtonHover, st.pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t("tabs", "menu")}
            accessibilityState={{ expanded: open }}
          >
            <Avatar name={who?.name || "?"} uri={who?.avatar} size={32} />
            <Icon name={open ? "close" : "menu"} size={22} />
            {anyBadge && !open && <View style={s.dot} />}
          </Pressable>

          {open && (
            <View style={s.menu} accessibilityRole="menu">
              {who?.name ? (
                <View style={s.menuHead}>
                  <Avatar name={who.name} uri={who.avatar} size={40} />
                  <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>{who.name}</Txt>
                </View>
              ) : null}
              {state.routes.map((route, index) => {
                const options = descriptors[route.key].options;
                const focused = state.index === index;
                const color = focused ? colors.primary : colors.onSurface;
                const label = String(options.title ?? route.name);
                return (
                  <Pressable
                    key={route.key}
                    onPress={() => go(index)}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: focused }}
                    style={(st) => [s.item, focused && s.itemOn, isHovered(st) && !focused && s.itemHover]}
                  >
                    {options.tabBarIcon?.({ focused, color, size: 22 })}
                    <Txt variant="body" color={color} style={{ flex: 1, fontWeight: focused ? "700" : "500" }}>
                      {label}
                    </Txt>
                    {options.tabBarBadge !== undefined && (
                      <View style={s.badge}>
                        <Txt variant="micro" color={colors.onError}>{String(options.tabBarBadge)}</Txt>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* A click anywhere else closes the menu. */}
      {open && <Pressable style={s.backdrop} onPress={() => setOpen(false)} accessibilityLabel={t("common", "close")} />}
    </View>
  );
}

const s = StyleSheet.create({
  phoneBar: { flexDirection: "row", backgroundColor: colors.surfaceContainerLowest, borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
  phoneTab: { flex: 1, height: layout.tabBarHeight, alignItems: "center", justifyContent: "center", gap: spacing.xs },
  phonePill: { width: 54, height: 26, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  phoneBadge: { position: "absolute", top: -4, right: 6, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.error },
  bar: {
    backgroundColor: colors.surfaceContainerLowest,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant,
    zIndex: 10,
  },
  inner: {
    width: "100%",
    maxWidth: CONTENT_MAX,
    alignSelf: "center",
    height: 64,
    paddingHorizontal: spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    zIndex: 12,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  wordmark: { fontSize: 22, fontWeight: "800", letterSpacing: -0.6, color: colors.primaryContainer },
  title: { flex: 1, textAlign: "center" },
  menuButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.xs,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLowest,
  },
  menuButtonHover: { backgroundColor: colors.surfaceContainer },
  dot: {
    position: "absolute",
    top: 4,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.error,
    borderWidth: border.strong,
    borderColor: colors.surfaceContainerLowest,
  },
  menu: {
    position: "absolute",
    top: 52,
    right: 0,
    width: 260,
    padding: spacing.sm,
    gap: spacing.xxs,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    zIndex: 20,
  },
  menuHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    marginBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  itemOn: { backgroundColor: colors.primaryFixed },
  itemHover: { backgroundColor: colors.surfaceContainer },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.error,
  },
  backdrop: {
    // Fixed on web so it covers the whole page, not just the bar.
    position: (Platform.OS === "web" ? "fixed" : "absolute") as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 5,
  },
});
