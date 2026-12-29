import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ChipRow } from "@/components/ChipRow";
import Logo from "@/components/Logo";
import { Bell, Body, Loader, LocaleToggle, Page } from "@/components/Screen";
import { SearchField } from "@/components/SearchField";
import TeacherCard from "@/components/TeacherCard";
import { Empty, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { layout, spacing } from "@/lib/theme";

export default function Discover() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState(params.filter ?? "all");
  useEffect(() => {
    if (params.filter) setFilter(params.filter);
  }, [params.filter]);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  // Search is server-side; wait for a pause in typing before asking.
  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(id);
  }, [input]);

  // Filter ids are stable across locales, so switching language keeps results.
  const filters = useQuery((o) => api.listDiscoveryFilters(o));
  const teachers = useQuery((o) => api.listTeachers({ ...o, query: search, filter }), [search, filter], { keep: true });

  return (
    <Page>
      <View style={s.bar}>
        <Logo size={28} />
        <Txt variant="heading" style={{ flex: 1 }}>
          Nexly
        </Txt>
        <LocaleToggle />
        <Bell />
      </View>
      <Body tight>
        <View style={{ gap: spacing.xs }}>
          <Txt variant="display">{t("discover", "heroTitle")}</Txt>
          <Txt muted>{t("discover", "heroLead")}</Txt>
        </View>
        <SearchField value={input} onChange={setInput} placeholder={t("discover", "searchPlaceholder")} />
        <Loader query={filters} skeleton="chips">
          {(list) => <ChipRow items={list} value={filter} onChange={setFilter} />}
        </Loader>
        <Loader query={teachers}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="search-off">{t("discover", "empty")}</Empty>
            ) : (
              <View>
                {list.map((teacher) => (
                  <TeacherCard key={teacher.id} teacher={teacher} />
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
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: layout.gutter, height: 60 },
});
