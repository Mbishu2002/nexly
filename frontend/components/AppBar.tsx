import { StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { IconButton, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { layout, spacing } from "@/lib/theme";

/** Goes back, or to `fallback` when this screen was opened directly (from a
 *  notification or a link). */
export function useBack(fallback: Href = "/") {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}

/** The header of every pushed screen: the way back, and nothing that repeats
 *  the page's own title. `title` is for pages whose content has none. */
export function AppBar({
  title,
  trailing,
  close,
  fallback,
  onBack,
  children,
}: {
  title?: string;
  trailing?: React.ReactNode;
  close?: boolean;
  fallback?: Href;
  /** Replaces going back, for steps inside one screen. */
  onBack?: () => void;
  children?: React.ReactNode;
}) {
  const back = useBack(fallback);
  const { t } = useI18n();
  return (
    <View style={s.bar}>
      <IconButton name={close ? "close" : "arrow-back"} label={t("common", close ? "close" : "back")} onPress={onBack ?? back} style={s.back} />
      {children ?? (
        <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
          {title ?? ""}
        </Txt>
      )}
      {trailing ? <View>{trailing}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  // The glyph, not its tap area, sits on the page margin.
  back: { marginLeft: -11 },
});
