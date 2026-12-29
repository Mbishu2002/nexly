import { ScrollView } from "react-native";
import { Chip } from "./ui";
import { layout, spacing } from "@/lib/theme";

/** Filters on one line, scrolling out to the edge of the screen. */
export function ChipRow({ items, value, onChange }: { items: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -layout.gutter, flexGrow: 0 }}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: layout.gutter }}
    >
      {items.map((f) => (
        <Chip key={f.id} label={f.label} selected={value === f.id} onPress={() => onChange(f.id)} />
      ))}
    </ScrollView>
  );
}
