import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Callout, ConfirmDialog, Empty, ErrorNote, Facts, Icon, Row, Section, Status, Txt, type IconName } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { useOpenChat } from "@/hooks/useOpenChat";
import { zoneLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { openAsset } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { colors, layout, spacing } from "@/lib/theme";
import type { Href } from "expo-router";

export default function LessonDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, fill, locale } = useI18n();
  const query = useQuery((o) => api.getLesson(id, o), [id]);
  const cancel = useMutation((lessonId: string) => api.cancelLesson(lessonId));
  const chat = useOpenChat();
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <Page>
      <AppBar fallback="/lessons" />
      <Loader query={query} skeleton="detail" page>
        {(lesson) => {
          if (!lesson) return <Empty icon="event-busy">{t("lessonDetail", "notFound")}</Empty>;
          // Over: finished, cancelled, or past without either being recorded.
          const open = (lesson.status === "confirmed" || lesson.status === "pending") && (lesson.joinable || lesson.countdown !== "");
          const primary: { label: string; icon?: IconName; to: Href } | null = lesson.joinable
            ? { label: t("lessonDetail", "join"), icon: "videocam", to: `/classroom/${lesson.id}` }
            : lesson.status === "completed"
              ? { label: t("lessonDetail", "review"), to: `/review/${lesson.id}` }
              : !open
                ? { label: t("lessonDetail", "bookAgain"), to: `/book/${lesson.teacherId}` }
                : null;
          const facts = [
            { label: t("lessonDetail", "format"), value: lesson.lessonType },
            { label: t("lessons", "languageLabel"), value: lesson.language },
            { label: t("lessonDetail", "level"), value: lesson.level },
          ].filter((f) => f.value);

          return (
            <>
              <Body>
                <View style={{ gap: spacing.md }}>
                  <Txt variant="title">{lesson.topic}</Txt>
                  <View>
                    <Txt bold>{fill(t("lessonDetail", "timeRange"), { date: lesson.date, from: lesson.time, to: lesson.endTime })}</Txt>
                    <Txt variant="label" muted>
                      {lesson.duration} min · {zoneLabel(lesson.tz)}
                    </Txt>
                  </View>
                  {lesson.status === "pending" ? <Status label={t("lessonDetail", "waiting")} tone="soon" /> : null}
                  {lesson.status === "cancelled" ? <Status label={lesson.statusLabel} tone="neutral" /> : null}
                  <Row to={`/teacher/${lesson.teacherId}`} lead={<Avatar name={lesson.teacher} uri={lesson.avatar} size={layout.lead} />} title={lesson.teacher} meta={lesson.teacherHeadline} />
                  {!primary && open ? (
                    <Txt variant="label" muted>
                      {lesson.countdown}. {t("lessonDetail", lesson.status === "pending" ? "waitingHint" : "notYet")}
                    </Txt>
                  ) : null}
                  <Button variant="text" busy={chat.busy} label={t("lessonDetail", "message")} onPress={() => chat.open(lesson.teacherId)} />
                  {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
                  {notice ? (
                    <Callout icon="check-circle" tone="good">
                      {notice}
                    </Callout>
                  ) : null}
                </View>

                {lesson.objectives.length ? (
                  <Section title={t("lessonDetail", "objectives")}>
                    <View style={{ gap: spacing.sm }}>
                      {lesson.objectives.map((o) => (
                        <View key={o} style={{ flexDirection: "row", gap: spacing.md }}>
                          <Txt color={colors.tertiary} bold>
                            •
                          </Txt>
                          <Txt style={{ flex: 1 }}>{o}</Txt>
                        </View>
                      ))}
                    </View>
                  </Section>
                ) : null}

                {lesson.materials.length ? (
                  <Section title={t("lessonDetail", "materials")}>
                    {lesson.materials.map((m) => (
                      <Row
                        key={m.id}
                        onPress={m.assetId ? () => void openAsset(m.assetId!).catch(() => {}) : undefined}
                        title={m.label}
                        meta={m.meta}
                        trailing={
                          m.assetId ? (
                            <Icon name="file-download" color={colors.primary} />
                          ) : (
                            <Txt variant="label" muted>
                              {t("course", "notUploaded")}
                            </Txt>
                          )
                        }
                      />
                    ))}
                  </Section>
                ) : null}

                {lesson.teacherNote ? (
                  <Section title={t("lessonDetail", "noteTitle")}>
                    <Txt>{lesson.teacherNote}</Txt>
                  </Section>
                ) : null}

                {facts.length ? (
                  <Section title={t("lessonDetail", "details")}>
                    <Facts items={facts} />
                  </Section>
                ) : null}

                {open ? (
                  <Section title={t("lessonDetail", "policyTitle")}>
                    <Txt variant="label" muted>
                      {lesson.policy}
                    </Txt>
                    {lesson.kind === "single" ? (
                      <View style={{ flexDirection: "row", gap: spacing.xl }}>
                        {lesson.changeable ? <Button variant="text" label={t("lessonDetail", "reschedule")} to={`/book/${lesson.teacherId}?move=${lesson.id}`} /> : null}
                        <Button variant="text" tone="quiet" label={t("lessonDetail", "cancel")} onPress={() => setAsking(true)} />
                      </View>
                    ) : (
                      <Button variant="text" tone="quiet" label={t("groups", "leaveYes")} to={`/group/${lesson.id}`} />
                    )}
                  </Section>
                ) : null}

                <Button variant="text" tone="quiet" label={t("report", "entry")} to={`/report/${lesson.id}`} />
              </Body>
              {primary ? (
                <Footer>
                  <Button full label={primary.label} icon={primary.icon} to={primary.to} />
                </Footer>
              ) : null}
              <ConfirmDialog
                open={asking}
                title={t("lessonDetail", "cancelTitle")}
                body={t("lessonDetail", lesson.changeable || lesson.status === "pending" ? "cancelFree" : "cancelLate")}
                confirm={t("lessonDetail", "cancelYes")}
                keep={t("lessonDetail", "keep")}
                busy={cancel.pending}
                error={cancel.error ? errorText(cancel.error, locale) : null}
                onClose={() => setAsking(false)}
                onConfirm={async () => {
                  const res = await cancel.run(lesson.id);
                  if (!res) return;
                  setAsking(false);
                  setNotice(t("lessonDetail", res.refunded ? "cancelledRefund" : "cancelledUsed"));
                  query.refetch();
                }}
              />
            </>
          );
        }}
      </Loader>
    </Page>
  );
}
