import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Txt } from "./ui";
import { formatXafShort, useFormatXaf } from "@/lib/i18n";
import { chart, spacing } from "@/lib/theme";
import type { RevenuePoint } from "@/lib/api/types";

const PLOT_HEIGHT = 120;

/** Weekly revenue: one series, one hue, no legend. The peak is labelled; a
 *  pressed week shows its own value instead. */
export default function RevenueChart({ data }: { data: RevenuePoint[] }) {
  const xaf = useFormatXaf();
  const [picked, setPicked] = useState<string | null>(null);
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <View style={s.plot}>
      {data.map((d) => (
        <Pressable
          key={d.label}
          onPress={() => setPicked(picked === d.label ? null : d.label)}
          accessibilityRole="button"
          accessibilityLabel={`${d.label}: ${xaf(d.value)}`}
          style={s.col}
        >
          <View style={s.barArea}>
            {d.label === (picked ?? peak.label) ? (
              <Txt variant="micro" numberOfLines={1}>
                {formatXafShort(d.value)}
              </Txt>
            ) : null}
            {d.value ? <View style={[s.bar, { height: Math.max(4, (d.value / max) * PLOT_HEIGHT) }, picked !== null && picked !== d.label && { opacity: 0.4 }]} /> : null}
          </View>
          <Txt variant="label" muted numberOfLines={1}>
            {d.label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  plot: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  col: { flex: 1, alignItems: "center", gap: spacing.sm },
  barArea: { width: "100%", height: PLOT_HEIGHT + 24, alignItems: "center", justifyContent: "flex-end", gap: spacing.xs },
  bar: { width: "100%", maxWidth: 32, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: chart.sequential },
});
