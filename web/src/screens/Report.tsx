import { useState } from "react";
import { dateWords } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, ErrorNote, Footer, Icon, Loader, RadioGroup, Success, Switch } from "../components/ui";
import { api, type ReportSource } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

/* Tells Nexly about a problem, from a lesson (/report/:id) or from a
 * conversation (/report/chat/:thread). */
export default function Report({ params }: ScreenProps) {
  const source: ReportSource = params.thread ? { kind: "thread", id: params.thread } : { kind: "session", id: params.id };
  const fallback = source.kind === "thread" ? `/chat/${source.id}` : "/lessons";
  const { t, fill, locale } = useI18n();
  const query = useQuery((o) => api.getReportContext(source, o), [source.kind, source.id]);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(false);
  const [ref, setRef] = useState<string | null>(null);
  const send = useMutation(api.submitReport);

  if (ref) {
    return (
      <Success icon={<Icon name="shield" size={36} />} title={t("report", "sentTitle")} body={fill(t("report", "sentBody"), { ref })}>
        <Button label={t("review", "home")} to="/" />
      </Success>
    );
  }

  return (
    <div className="screen screen-narrow">
      <AppBar close title="" fallback={fallback} />
      <Loader query={query} skeleton="form" page>
        {(ctx) => {
          const short = Math.max(0, ctx.minDetailChars - details.trim().length);
          const about = [ctx.target.subject || t("report", "inChat"), dateWords(ctx.target.when, locale)].filter(Boolean).join(" · ");
          return (
            <>
              <div className="content">
                <header className="stack">
                  <h1 className="t-title">{t("report", "title")}</h1>
                  <p className="t-body muted">{ctx.promise}</p>
                  <div className="row gap-lg">
                    <Avatar name={ctx.target.person} uri={ctx.target.avatar ?? undefined} size={56} />
                    <span className="grow">
                      <span className="t-subheading block">{ctx.target.person}</span>
                      <span className="t-label muted">{about}</span>
                    </span>
                  </div>
                </header>

                <section>
                  <h2 className="t-heading">{t("report", "reasonTitle")}</h2>
                  <RadioGroup className="options" label={t("report", "reasonTitle")}>
                    {ctx.reasons.map((r) => (
                      <button key={r.id} type="button" role="radio" aria-checked={reason === r.id} className={`choice items-start${reason === r.id ? " on" : ""}`} onClick={() => setReason(r.id)}>
                        <span className="radio" aria-hidden="true" />
                        <span className="grow stack-sm gap-2xs">
                          <span className="t-subheading">{r.label}</span>
                          <span className="t-label muted">{r.detail}</span>
                        </span>
                      </button>
                    ))}
                  </RadioGroup>
                </section>

                <div className="stack">
                  <label className="field">
                    <span className="t-heading">{t("report", "detailsTitle")}</span>
                    <textarea className="textarea" rows={5} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t("report", "detailsPlaceholder")} />
                    <span className="hint">{fill(t("report", "detailsMin"), { n: ctx.minDetailChars })}</span>
                  </label>
                  {ctx.canBlock ? (
                    <div className="row gap-lg">
                      <span className="grow">
                        <span className="t-body block">{fill(t("report", "blockToo"), { name: ctx.target.person })}</span>
                        <span className="t-label muted">{t("report", "blockHint")}</span>
                      </span>
                      <Switch checked={block} onChange={setBlock} label={fill(t("report", "blockToo"), { name: ctx.target.person })} />
                    </div>
                  ) : null}
                </div>
              </div>
              <Footer>
                {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
                {!reason || short ? (
                  <p className="t-label muted">{reason ? fill(t("report", "needDetails"), { n: short }) : t("report", "needReason")}</p>
                ) : null}
                <Button
                  full
                  busy={send.pending}
                  disabled={!reason || short > 0}
                  label={t("report", "cta")}
                  onClick={async () => {
                    const res = await send.run({ source, reason: reason!, details: details.trim(), block: ctx.canBlock && block });
                    if (res) setRef(res.ref);
                  }}
                />
              </Footer>
            </>
          );
        }}
      </Loader>
    </div>
  );
}
