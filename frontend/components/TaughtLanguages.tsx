import { View } from "react-native";
import { IconButton, Select, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";
import type { Fluency, Language, TaughtLanguageInput } from "@/lib/api/types";

const LEVELS: Fluency[] = ["native", "fluent", "advanced"];
/** The most languages the server keeps for one teacher. */
const MAX = 8;

/** The languages someone teaches, each with how well they speak it. */
export function TaughtLanguages({ catalogue, value, onChange }: { catalogue: Language[]; value: TaughtLanguageInput[]; onChange: (next: TaughtLanguageInput[]) => void }) {
  const { t, fill } = useI18n();
  const name = (slug: string) => catalogue.find((l) => l.slug === slug)?.name ?? slug;
  const left = catalogue.filter((l) => !value.some((v) => v.slug === l.slug));
  return (
    <View style={{ gap: spacing.md }}>
      {value.map((v) => (
        <View key={v.slug} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Txt variant="subheading" style={{ flex: 1 }}>
            {name(v.slug)}
          </Txt>
          <Select
            hideLabel
            style={{ width: 200 }}
            label={fill(t("teacherEdit", "levelOf"), { language: name(v.slug) })}
            value={v.level}
            options={LEVELS.map((l) => ({ value: l, label: t("teacherEdit", l) }))}
            onChange={(level) => onChange(value.map((x) => (x.slug === v.slug ? { ...x, level } : x)))}
          />
          <IconButton name="close" size={20} color={colors.onSurfaceVariant} label={`${t("common", "remove")}: ${name(v.slug)}`} onPress={() => onChange(value.filter((x) => x.slug !== v.slug))} style={{ marginRight: -11 }} />
        </View>
      ))}
      {left.length && value.length < MAX ? (
        <Select
          hideLabel
          label={t("teacherEdit", "addLanguage")}
          placeholder={t("teacherEdit", "addLanguage")}
          value={null}
          options={(["heritage", "international"] as const).flatMap((kind) =>
            left.filter((l) => l.kind === kind).map((l) => ({ value: l.slug, label: l.name, group: t("onboarding", kind === "heritage" ? "languagesTitle" : "internationalTitle") })),
          )}
          onChange={(slug) => onChange([...value, { slug, level: "native" }])}
        />
      ) : null}
    </View>
  );
}
