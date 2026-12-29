import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Chip, ConfirmDialog, Empty, ErrorNote, Field, Row, Section, Status, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { dateWords, shortDate } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import type { LearnerDetail, LearnerLessonRow, LearnerNoteKind } from "@/lib/api/types";

/* What a teacher keeps on one learner: lessons to come and past, a private
 * note, and the way to the conversation. */
export default function Student() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getLearner(id, o), [id]);
  return (
    <Page>
      <AppBar fallback="/roster" />
      <Loader query={query} skeleton="detail" page>
        {(detail) => (detail ? <Detail detail={detail} onChange={query.refetch} /> : <Empty icon="person-off">{t("student", "notFound")}</Empty>)}
      </Loader>
    </Page>
  );
}

function Detail({ detail, onChange }: { detail: LearnerDetail; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const l = detail.learner;
  const [cancelling, setCancelling] = useState<LearnerLessonRow | null>(null);
  const cancel = useMutation(api.teacherCancelLesson);
  const coming = detail.lessons.filter((x) => x.status === "confirmed" || x.status === "pending");
  const past = detail.lessons.filter((x) => !coming.includes(x));

  return (
    <Body>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        <Avatar name={l.name} uri={l.avatar} size={80} />
        <View style={{ flex: 1 }}>
          <Txt variant="title">{l.name}</Txt>
          <Txt muted>
            {t("student", "level")} {detail.level} · {detail.lessonsCompleted} {t("student", "completed")}
          </Txt>
          {detail.threadId ? <Button variant="text" label={t("student", "message")} to={`/chat/${detail.threadId}`} /> : null}
        </View>
      </View>

      {coming.length ? (
        <Section title={t("student", "comingTitle")}>
          {coming.map((x) => (
            <View key={x.id} style={{ paddingVertical: spacing.sm }}>
              <Txt variant="subheading">{x.topic}</Txt>
              <Txt variant="label" muted>
                {shortDate(x.date, locale)}, {x.time}
              </Txt>
              {x.status === "pending" ? <Status tone="soon" label={t("student", "statusPending")} /> : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xl }}>
                <Button variant="text" label={t("student", "attachMaterial")} to={`/teacher-library?lessonId=${encodeURIComponent(x.id)}`} />
                <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={() => setCancelling(x)} />
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      <Note detail={detail} onSaved={onChange} />

      <Section title={t("student", "historyTitle")}>
        {past.length === 0 ? <Txt muted>{t("student", "noLessons")}</Txt> : null}
        {past.map((x) => (
          <Row
            key={x.id}
            title={x.topic}
            meta={`${dateWords(x.date, locale)}, ${x.time}`}
            trailing={x.status === "cancelled" ? <Status tone="neutral" label={t("student", "statusCancelled")} /> : <View />}
          />
        ))}
      </Section>

      <ConfirmDialog
        open={cancelling !== null}
        title={t("teacherSchedule", "cancelTitle")}
        body={fill(t("teacherSchedule", "cancelBody"), { name: l.name })}
        confirm={t("teacherSchedule", "cancelYes")}
        keep={t("teacherSchedule", "cancelKeep")}
        busy={cancel.pending}
        error={cancel.error ? errorText(cancel.error, locale) : null}
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          if (!(await cancel.run(cancelling!.id))) return;
          setCancelling(null);
          onChange();
        }}
      />
    </Body>
  );
}

const KINDS = [
  { id: "text", label: "kindText" },
  { id: "goal", label: "kindGoal" },
  { id: "info", label: "kindInfo" },
] as const;

function Note({ detail, onSaved }: { detail: LearnerDetail; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const { id, note: savedNote = "", noteKind } = detail.learner;
  const savedKind: LearnerNoteKind = noteKind === "goal" || noteKind === "info" ? noteKind : "text";
  const [note, setNote] = useState(savedNote);
  const [kind, setKind] = useState<LearnerNoteKind>(savedKind);
  const save = useMutation(api.saveLearnerNote);
  useEffect(() => {
    setNote(savedNote);
    setKind(savedKind);
  }, [savedNote, savedKind]);
  const changed = note.trim() !== savedNote.trim() || (note.trim() !== "" && kind !== savedKind);

  return (
    <View style={{ gap: spacing.md }}>
      <View>
        <Txt variant="heading">{t("student", "noteTitle")}</Txt>
        <Txt variant="label" muted>
          {t("student", "noteLead")}
        </Txt>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {KINDS.map((k) => (
          <Chip key={k.id} label={t("student", k.label)} selected={kind === k.id} onPress={() => setKind(k.id)} />
        ))}
      </View>
      <Field label={t("student", "yourNote")} multiline maxLength={4000} value={note} placeholder={t("student", "notePlaceholder")} onChangeText={setNote} />
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      {changed ? (
        <Button
          busy={save.pending}
          label={t("student", "saveNote")}
          style={{ alignSelf: "flex-start" }}
          onPress={async () => {
            if (await save.run({ learnerId: id, body: note.trim(), kind })) onSaved();
          }}
        />
      ) : null}
    </View>
  );
}
