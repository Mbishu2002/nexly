/* Placeholders shaped like the content on its way, so nothing jumps when it
 * lands. Mirrors web/src/components/Skeleton.tsx. */

import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View, type DimensionValue } from "react-native";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";

export type SkeletonShape = "rows" | "chips" | "detail" | "form" | "chat" | "figures" | "days" | "text";

const Bar = ({ w, h = 14 }: { w: DimensionValue; h?: number }) => <View style={[s.block, { width: w, height: h }]} />;

const Rows = ({ n }: { n: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <View key={i} style={s.row}>
        <View style={[s.block, s.lead]} />
        <View style={s.lines}>
          <Bar w={i % 2 ? "38%" : "48%"} h={16} />
          <Bar w={i % 2 ? "82%" : "70%"} />
        </View>
      </View>
    ))}
  </>
);

const Lines = () => (
  <View style={{ gap: spacing.sm }}>
    <Bar w="100%" />
    <Bar w="92%" />
    <Bar w="64%" />
  </View>
);

function shapeOf(shape: SkeletonShape) {
  switch (shape) {
    case "rows":
      return <Rows n={4} />;
    case "chips":
      return <View style={s.inline}>{[72, 96, 84].map((w) => <View key={w} style={[s.block, s.pill, { width: w }]} />)}</View>;
    case "days":
      return <View style={s.inline}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={[s.block, s.day]} />)}</View>;
    case "chat":
      return (
        <>
          {(["58%", "42%", "66%", "36%"] as const).map((w, i) => (
            <View key={w} style={[s.block, s.bubble, { width: w, alignSelf: i % 2 ? "flex-end" : "flex-start" }]} />
          ))}
        </>
      );
    case "figures":
      return (
        <>
          <Bar w={140} />
          <Bar w={220} h={40} />
          <Rows n={3} />
        </>
      );
    case "form":
      return (
        <>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ gap: spacing.sm }}>
              <Bar w={120} />
              <View style={[s.block, s.input]} />
            </View>
          ))}
        </>
      );
    case "text":
      return <Lines />;
    case "detail":
      return (
        <>
          <View style={s.row}>
            <View style={[s.block, s.leadLarge]} />
            <View style={s.lines}>
              <Bar w="62%" h={26} />
              <Bar w="40%" />
            </View>
          </View>
          <Lines />
          <Rows n={2} />
        </>
      );
  }
}

export function Skeleton({ shape = "rows", page = false }: { shape?: SkeletonShape; /** Stands in for a whole page: adds its gutters. */ page?: boolean }) {
  const { t } = useI18n();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let gone = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((still) => {
        if (still || gone) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
          ]),
        );
        loop.start();
      });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("common", "loading")}
      style={[s.body, page && s.page, { opacity }]}
    >
      {shapeOf(shape)}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  body: { gap: spacing.xl, paddingVertical: layout.rowY },
  page: { paddingHorizontal: layout.gutter },
  block: { backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  lines: { flex: 1, gap: spacing.sm },
  inline: { flexDirection: "row", gap: spacing.sm, overflow: "hidden" },
  lead: { width: layout.lead, height: layout.lead, borderRadius: layout.lead / 2 },
  leadLarge: { width: 88, height: 88, borderRadius: 44 },
  pill: { height: 32, borderRadius: radius.pill },
  day: { width: 58, height: 76, borderRadius: radius.lg },
  bubble: { height: 52, borderRadius: radius.lg },
  input: { height: layout.controlHeight, borderRadius: radius.md },
});
