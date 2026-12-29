import { useState } from "react";
import { View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { AppBar } from "./AppBar";
import { Body, Footer, Loader, Page } from "./Screen";
import { Avatar, Button, Choice, ErrorNote, Field, Row, Section, Success, SwitchRow, Txt } from "./ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { dateWords } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { layout, spacing } from "@/lib/theme";
import type { ReportSource } from "@/lib/api/types";

/** Tells Nexly about a problem, from a lesson or from a conversation. */
export function ReportForm({ source, fallback }: { source: ReportSource; fallback: Href }) {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const query = useQuery((o) => api.getReportContext(source, o), [source.kind, source.id]);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(false);
  const [ref, setRef] = useState<string | null>(null);
  const send = useMutation(api.submitReport);

  if (ref) {
    return (
      <Success icon="shield" title={t("report", "sentTitle")} body={fill(t("report", "sentBody"), { ref })}>
        <Button label={t("review", "home")} onPress={() => router.replace("/")} />
      </Success>
    );
  }

  return (
    <Page>
      <AppBar close fallback={fallback} />
      <Loader query={query} skeleton="form" page>
        {(ctx) => {
          const short = Math.max(0, ctx.minDetailChars - details.trim().length);
          const about = [ctx.target.subject || t("report", "inChat"), dateWords(ctx.target.when, locale)].filter(Boolean).join(" · ");
          return (
            <>
              <Body>
                <View style={{ gap: spacing.md }}>
                  <Txt variant="title">{t("report", "title")}</Txt>
                  <Txt muted>{ctx.promise}</Txt>
                  <Row lead={<Avatar name={ctx.target.person} uri={ctx.target.avatar} size={layout.lead} />} title={ctx.target.person} meta={about} />
                </View>
                <Section title={t("report", "reasonTitle")}>
                  <View accessibilityRole="radiogroup">
                    {ctx.reasons.map((r) => (
                      <Choice key={r.id} title={r.label} meta={r.detail} selected={reason === r.id} onPress={() => setReason(r.id)} />
                    ))}
                  </View>
                </Section>
                <View style={{ gap: spacing.lg }}>
                  <Field
                    label={t("report", "detailsTitle")}
                    hint={fill(t("report", "detailsMin"), { n: ctx.minDetailChars })}
                    multiline
                    value={details}
                    onChangeText={setDetails}
                    placeholder={t("report", "detailsPlaceholder")}
                  />
                  {ctx.canBlock ? <SwitchRow title={fill(t("report", "blockToo"), { name: ctx.target.person })} hint={t("report", "blockHint")} checked={block} onChange={setBlock} /> : null}
                </View>
              </Body>
              <Footer>
                {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
                {!reason || short ? (
                  <Txt variant="label" muted center>
                    {reason ? fill(t("report", "needDetails"), { n: short }) : t("report", "needReason")}
                  </Txt>
                ) : null}
                <Button
                  full
                  busy={send.pending}
                  disabled={!reason || short > 0}
                  label={t("report", "cta")}
                  onPress={async () => {
                    const res = await send.run({ source, reason: reason!, details: details.trim(), block: ctx.canBlock && block });
                    if (res) setRef(res.ref);
                  }}
                />
              </Footer>
            </>
          );
        }}
      </Loader>
    </Page>
  );
}
