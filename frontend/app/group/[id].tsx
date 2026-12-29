import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Callout, ConfirmDialog, ErrorNote, Facts, Row, Section, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { shortDate, zoneLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { layout, spacing } from "@/lib/theme";
import type { GroupSessionDetail } from "@/lib/api/types";

/* One group session: join or leave it; its teacher opens or cancels it. */
export default function Group() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery((o) => api.getGroupSession(id, o), [id]);
  return (
    <Page>
      <AppBar fallback="/groups" />
      <Loader query={query} skeleton="detail" page>
        {(g) => <Detail key={g.id} group={g} onChange={query.refetch} />}
      </Loader>
    </Page>
  );
}

function Detail({ group: g, onChange }: { group: GroupSessionDetail; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setAsking(false);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };
  const join = () =>
    run(async () => {
      await api.joinGroupSession(g.id);
      setNotice(t("groups", "joinedNotice"));
      onChange();
    });
  const leave = () =>
    run(async () => {
      if (g.mine) {
        await api.cancelGroup(g.id);
        router.dismissTo("/schedule");
        return;
      }
      const { refunded } = await api.leaveGroupSession(g.id);
      setNotice(refunded ? `${t("groups", "left")} ${t("groups", "leaveFree")}` : t("groups", "left"));
      onChange();
    });

  const open = g.status === "confirmed" || g.status === "pending";
  const full = g.seatsLeft <= 0 && !g.joined;
  const going = g.joined || g.mine;
  const seats = full ? t("groups", "full") : g.seatsLeft === 1 ? t("groups", "oneSeat") : fill(t("groups", "seatsLeft"), { n: g.seatsLeft });
  const facts = [
    { label: t("lessons", "languageLabel"), value: g.language },
    { label: t("lessonDetail", "level"), value: g.level },
    { label: t("groups", "seatsLabel"), value: open ? seats : `${g.booked}/${g.capacity}` },
  ].filter((f) => f.value);

  return (
    <>
      <Body>
        <View style={{ gap: spacing.md }}>
          <Txt variant="title">{g.topic}</Txt>
          <View>
            <Txt bold>
              {shortDate(g.date, locale)}, {g.time}
            </Txt>
            <Txt variant="label" muted>
              {g.duration} min · {zoneLabel(g.tz)}
            </Txt>
          </View>
          {g.status === "over" ? (
            <Status tone="neutral" label={t("groups", "over")} />
          ) : g.status === "cancelled" ? (
            <Status tone="neutral" label={t("groups", "cancelled")} />
          ) : g.joined ? (
            <Status label={t("groups", "joined")} />
          ) : null}
          {g.mine ? null : <Row to={`/teacher/${g.teacherId}`} lead={<Avatar name={g.teacher} uri={g.avatar} size={layout.lead} />} title={g.teacher} meta={g.teacherHeadline} />}
          {going && open && !g.joinable ? (
            <Txt variant="label" muted>
              {t("lessonDetail", "notYet")}
            </Txt>
          ) : null}
          {notice ? (
            <Callout icon="check-circle" tone="good">
              {notice}
            </Callout>
          ) : null}
        </View>
        {g.description ? (
          <Section title={t("groups", "aboutTitle")}>
            <Txt>{g.description}</Txt>
          </Section>
        ) : null}
        {g.people.length ? (
          <Section title={t("groups", "peopleTitle")}>
            <Txt>{g.people.join(", ")}</Txt>
          </Section>
        ) : null}
        <Section title={t("lessonDetail", "details")}>
          <Facts items={facts} />
        </Section>
        {going && open ? (
          <Button
            variant="text"
            tone={g.mine ? "danger" : "quiet"}
            label={t("groups", g.mine ? "cancelSession" : "leaveYes")}
            onPress={() => {
              setError(null);
              setAsking(true);
            }}
          />
        ) : null}
      </Body>
      {going && g.joinable ? (
        <Footer>
          <Button full icon="videocam" label={t("lessonDetail", "join")} to={`/classroom/${g.id}`} />
        </Footer>
      ) : !going && open && !full ? (
        <Footer>
          {error ? (
            <ErrorNote>{error}</ErrorNote>
          ) : (
            <Txt variant="label" muted center>
              {t("booking", "oneCredit")}
            </Txt>
          )}
          <Button full busy={busy} label={t("groups", "joinCta")} onPress={join} />
        </Footer>
      ) : null}
      <ConfirmDialog
        open={asking}
        title={t("groups", g.mine ? "cancelTitle" : "leaveTitle")}
        body={t("groups", g.mine ? "cancelBody" : g.refundable ? "leaveFree" : "leaveLate")}
        confirm={t("groups", g.mine ? "cancelSession" : "leaveYes")}
        keep={t("groups", g.mine ? "keepSession" : "stay")}
        busy={busy}
        error={asking ? error : null}
        onClose={() => setAsking(false)}
        onConfirm={leave}
      />
    </>
  );
}
