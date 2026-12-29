import { StyleSheet, TextInput, View } from "react-native";
import { Icon, withFont } from "./ui";
import { colors, layout, radius, spacing, type } from "@/lib/theme";

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View style={s.box}>
      <Icon name="search" size={20} color={colors.onSurfaceVariant} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={colors.onSurfaceVariant}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={withFont(s.input)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, height: layout.controlHeight, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer },
  input: { flex: 1, height: "100%", padding: 0, fontSize: type.body.fontSize, color: colors.onSurface },
});
