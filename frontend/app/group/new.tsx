import { useMemo, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Button, ErrorNote, Field, Select, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { addDays, shortDate, zoneLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import type { GroupInput, Onboarding, TeacherEdit } from "@/lib/api/types";

const DURATIONS = [45, 60, 90, 120];
/** The server's largest group. */
const SIZES = [2, 3, 4, 5, 6];
/** Every quarter of an hour from 06:00 to 22:00. */
const TIMES = Array.from({ length: 65 }, (_, i) => `${String(6 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
const DAYS_AHEAD = 60;

export default function GroupNew() {
  const query = useQuery(async (o) => {
    const [me, options, settings] = await Promise.all([api.getTeacherEdit(o), api.getOnboarding(o), api.getSettings(o)]);
    return { me, options, tz: settings.timezone };
  });
  return (
    <Page>
      <AppBar fallback="/schedule" />
      <Loader query={query} skeleton="form" page>
        {(d) => <Form {...d} />}
      </Loader>
    </Page>
  );
}

function Form({ me, options, tz }: { me: TeacherEdit; options: Onboarding; tz: string }) {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const [today] = useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: tz }));
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((d) => ({ value: d, label: shortDate(d, locale) })), [today, locale]);
  const [form, setForm] = useState<GroupInput>({
    topic: "",
    description: "",
    language: me.languages[0]?.slug ?? "",
    level: "",
    day: addDays(today, 7),
    time: "16:00",
    duration: 60,
    capacity: 6,
  });
  const set = (patch: Partial<GroupInput>) => setForm((f) => ({ ...f, ...patch }));
  const create = useMutation(api.createGroup);
  const ready = form.topic.trim().length >= 3 && form.language !== "";

  return (
    <>
      <Body tight>
        <View style={{ gap: spacing.xs }}>
          <Txt variant="title">{t("groups", "newTitle")}</Txt>
          <Txt muted>{t("groups", "newLead")}</Txt>
        </View>
        <Field label={t("groups", "topic")} maxLength={120} value={form.topic} placeholder={t("groups", "topicPlaceholder")} onChangeText={(topic) => set({ topic })} />
        <Field label={t("groups", "description")} multiline maxLength={1000} value={form.description} onChangeText={(description) => set({ description })} />
        <Select label={t("lessons", "languageLabel")} value={form.language} options={me.languages.map((l) => ({ value: l.slug, label: l.name }))} onChange={(language) => set({ language })} />
        <Select
          label={t("lessonDetail", "level")}
          value={form.level}
          options={[{ value: "", label: t("groups", "anyLevel") }, ...options.levels.map((l) => ({ value: l.code, label: `${l.code} · ${l.label}` }))]}
          onChange={(level) => set({ level })}
        />
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Select style={{ flex: 3 }} label={t("groups", "day")} value={form.day} options={days} onChange={(day) => set({ day })} />
          <Select style={{ flex: 2 }} label={t("groups", "time")} value={form.time} options={TIMES.map((x) => ({ value: x, label: x }))} onChange={(time) => set({ time })} />
        </View>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Select style={{ flex: 1 }} label={t("groups", "duration")} value={form.duration} options={DURATIONS.map((n) => ({ value: n, label: `${n} min` }))} onChange={(duration) => set({ duration })} />
          <Select style={{ flex: 1 }} label={t("groups", "capacity")} value={form.capacity} options={SIZES.map((n) => ({ value: n, label: String(n) }))} onChange={(capacity) => set({ capacity })} />
        </View>
        <Txt variant="label" muted>
          {fill(t("groups", "times"), { tz: zoneLabel(tz) })}
        </Txt>
      </Body>
      <Footer>
        {create.error ? <ErrorNote>{errorText(create.error, locale)}</ErrorNote> : null}
        <Button
          full
          busy={create.pending}
          disabled={!ready}
          label={t("groups", "createCta")}
          onPress={async () => {
            const made = await create.run({ ...form, topic: form.topic.trim(), description: form.description.trim() });
            if (made) router.replace(`/group/${made.id}`);
          }}
        />
      </Footer>
    </>
  );
}
