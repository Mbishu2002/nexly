import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { CourseRow } from "@/components/CourseRow";
import { Body, Loader, Page, TabHeader } from "@/components/Screen";
import { Avatar, Button, Chevron, DateBadge, Empty, ErrorNote, Icon, Row, Section, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useOpenChat } from "@/hooks/useOpenChat";
import { zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";
import type { Lesson } from "@/lib/api/types";

/** Pending and cancelled are worth saying; confirmed and completed are not. */
function LessonStatus({ lesson: l }: { lesson: Lesson }) {
  if (l.status === "pending") return <Status label={l.statusLabel} tone="soon" />;
  if (l.status === "cancelled") return <Status label={l.statusLabel} tone="neutral" />;
  return null;
}

function LessonRow({ lesson: l }: { lesson: Lesson }) {
  const { t } = useI18n();
  // The badge has the date already; "Today" and "Tomorrow" still help.
  const meta = [/\d/.test(l.date) ? l.time : `${l.date}, ${l.time}`, `${l.duration} min`, l.teacher, l.kind === "group" ? t("lessons", "group") : null].filter(Boolean).join(" · ");
  return (
    <Row
      to={`/lesson/${l.id}`}
      lead={<DateBadge iso={l.day} />}
      title={l.topic}
      meta={
        <>
          <Txt variant="label" muted>
            {meta}
          </Txt>
          <LessonStatus lesson={l} />
        </>
      }
      trailing={<Chevron />}
    />
  );
}

/** What the page is for: the lesson that comes next. */
function NextLesson({ lesson: l }: { lesson: Lesson }) {
  const { t, fill } = useI18n();
  const chat = useOpenChat();
  return (
    <View style={{ gap: spacing.md }}>
      <Row
        to={`/lesson/${l.id}`}
        lead={<Avatar name={l.teacher} uri={l.avatar} size={72} />}
        title={<Txt variant="heading">{l.topic}</Txt>}
        meta={
          <>
            <Txt bold>
              {l.date}, {l.time}
            </Txt>
            <Txt variant="label" muted>
              {l.duration} min · {fill(t("lessons", "withTeacher"), { name: l.teacher })}
            </Txt>
            <LessonStatus lesson={l} />
          </>
        }
        trailing={<View />}
      />
      <View style={s.actions}>
        {l.joinable ? <Button label={t("lessons", "join")} icon="videocam" to={`/classroom/${l.id}`} /> : null}
        <Button variant="text" busy={chat.busy} label={t("common", "message")} onPress={() => chat.open(l.teacherId)} />
      </View>
      {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
    </View>
  );
}

export default function Lessons() {
  const { t } = useI18n();
  const lessons = useQuery((o) => api.listUpcomingLessons(o));
  const past = useQuery((o) => api.listPastLessons(o));
  const courses = useQuery((o) => api.listCourses(o));
  const [allPast, setAllPast] = useState(false);

  return (
    <Page>
      <TabHeader title={t("lessons", "title")}>
        {lessons.data?.[0] ? <Button variant="text" tone="quiet" icon="schedule" label={zoneLabel(lessons.data[0].tz)} to="/settings/timezone" /> : null}
      </TabHeader>
      <Body>
        <Loader query={lessons}>
          {([next, ...later]) =>
            next ? (
              <>
                <NextLesson lesson={next} />
                {later.length ? (
                  <Section title={t("lessons", "later")}>
                    {later.map((l) => (
                      <LessonRow key={l.id} lesson={l} />
                    ))}
                  </Section>
                ) : null}
              </>
            ) : (
              <Empty icon="event-available" action={<Button variant="text" label={t("lessons", "findTeacher")} to="/discover" style={{ alignSelf: "center" }} />}>
                {t("lessons", "noUpcoming")}
              </Empty>
            )
          }
        </Loader>

        <Section title={t("groups", "entry")}>
          <Row
            to="/groups"
            lead={
              <View style={s.leadIcon}>
                <Icon name="groups" size={26} color={colors.primary} />
              </View>
            }
            title={t("groups", "entryHint")}
            meta={t("groups", "leadShort")}
          />
        </Section>

        <Section title={t("lessons", "coursesTitle")} action={<Button variant="text" label={t("lessons", "browseCourses")} to="/courses" />}>
          <Loader query={courses}>
            {(list) => {
              const mine = list.filter((c) => c.enrolled);
              return mine.length ? (
                <View>
                  {mine.map((c) => (
                    <CourseRow key={c.id} course={c} />
                  ))}
                </View>
              ) : (
                <Txt variant="label" muted>
                  {t("lessons", "noCourses")}
                </Txt>
              );
            }}
          </Loader>
        </Section>

        <Section title={t("lessons", "past")}>
          <Loader query={past}>
            {(list) => (
              <View>
                {list.length === 0 ? (
                  <Txt variant="label" muted>
                    {t("lessons", "noPast")}
                  </Txt>
                ) : null}
                {(allPast ? list : list.slice(0, 3)).map((l) => (
                  <LessonRow key={l.id} lesson={l} />
                ))}
                {list.length > 3 && !allPast ? <Button variant="text" label={t("lessons", "allPast")} onPress={() => setAllPast(true)} /> : null}
              </View>
            )}
          </Loader>
        </Section>
      </Body>
    </Page>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xl },
  leadIcon: { width: layout.lead, height: layout.lead, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainer },
});
