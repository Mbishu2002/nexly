import { useEffect, useState } from "react";
import { AppBar, Button, Card, Chip, ErrorNote, Icon, Loader, SectionHeader, Success, Switch } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

/* Safety report about a lesson: reason, details, evidence, protections. */
export default function Report({ params }: ScreenProps) {
  const { id } = params;
  const { t, fill } = useI18n();
  const query = useQuery((o) => api.getReportContext(id, o), [id]);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [attached, setAttached] = useState(true);
  const [toggles, setToggles] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const ctx = query.data;

  // Defaults come from the server, so policy changes need no release.
  useEffect(() => {
    if (ctx && toggles === null) setToggles(Object.fromEntries(ctx.protections.map((p) => [p.id, p.defaultOn])));
  }, [ctx, toggles]);

  return (
    <div className="screen screen-narrow">
      <Loader query={query}>
        {(data) => {
          const active = toggles ?? Object.fromEntries(data.protections.map((p) => [p.id, p.defaultOn]));
          const shortfall = Math.max(0, data.minDetailChars - details.trim().length);
          const canSubmit = reason !== null && shortfall === 0;

          if (sent) {
            const applied = data.protections.filter((p) => active[p.id]);
            return (
              <Success
                icon={<Icon name="shield" size={36} />}
                tone="primary"
                title={t("report", "sentTitle")}
                body={`${t("report", "ref")} ${data.target.ref}. ${t("report", "sentBody")}`}
              >
                {applied.length ? (
                  <Card className="stack" flat>
                    <span className="t-micro muted">{t("report", "appliedTitle")}</span>
                    {applied.map((a) => (
                      <span key={a.id} className="row">
                        <Icon name="check-circle" size={16} color="var(--tertiary)" />
                        <span className="t-caption">{a.label}</span>
                      </span>
                    ))}
                  </Card>
                ) : null}
                <Button full label={t("review", "home")} to="/discover" />
              </Success>
            );
          }

          return (
            <>
              <AppBar close fallback="/lessons">
                <span className="grow">
                  <span className="t-heading" style={{ display: "block" }}>{t("report", "title")}</span>
                  <span className="t-caption muted">{t("report", "platform")}</span>
                </span>
              </AppBar>
              <div className="content">
                <Card className="stack tint-tertiary" flat>
                  <span className="row" style={{ color: "var(--on-tertiary-fixed)" }}>
                    <Icon name="verified-user" size={20} />
                    <span className="t-subheading grow">{data.promise.headline}</span>
                  </span>
                  <p className="t-caption" style={{ color: "var(--on-tertiary-fixed-variant)" }}>{data.promise.body}</p>
                  <div className="row-wrap">
                    <Chip label={data.promise.sla} tone="tertiary" icon="schedule" />
                    <Chip label={data.promise.compliance} icon="verified" />
                  </div>
                </Card>

                <section>
                  <SectionHeader title={t("report", "targetTitle")} trailing={data.target.kind} />
                  <Card className="row-top" >
                    <span className="tile" style={{ background: "var(--error)", color: "var(--on-error)", borderRadius: "50%" }}>
                      <Icon name="priority-high" size={20} />
                    </span>
                    <span className="grow stack-sm" style={{ gap: 2 }}>
                      <span className="row">
                        <span className="t-subheading clamp1">{data.target.person}</span>
                        <Chip label={data.target.role} />
                      </span>
                      <span className="t-caption muted">{data.target.subject}</span>
                      <span className="t-caption muted">
                        {t("report", "ref")} : {data.target.ref} • {data.target.when}
                      </span>
                    </span>
                  </Card>
                </section>

                <section>
                  <SectionHeader title={t("report", "reasonTitle")} trailing={t("common", "required")} />
                  <p className="t-label muted" style={{ marginBottom: 12 }}>{t("report", "reasonLead")}</p>
                  <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label={t("report", "reasonTitle")}>
                    {data.reasons.map((r) => {
                      const on = reason === r.id;
                      return (
                        <button key={r.id} type="button" role="radio" aria-checked={on} className={`choice${on ? " on" : ""}`} style={{ alignItems: "flex-start" }} onClick={() => setReason(r.id)}>
                          <span className={`checkbox${on ? " on" : ""}`} style={{ borderRadius: "50%" }}>{on ? <Icon name="check" size={13} /> : null}</span>
                          <span className="grow stack-sm" style={{ gap: 4 }}>
                            <span className="t-label" style={{ fontWeight: on ? 700 : 600 }}>{r.label}</span>
                            <span className="t-caption muted">{r.detail}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section>
                  <SectionHeader title={t("report", "detailsTitle")} trailing={shortfall ? fill(t("report", "detailsMin"), { n: data.minDetailChars }) : t("report", "detailsOk")} />
                  <p className="t-label muted" style={{ marginBottom: 12 }}>{t("report", "detailsLead")}</p>
                  <label>
                    <span className="sr">{t("report", "detailsTitle")}</span>
                    <textarea
                      className="textarea"
                      style={shortfall === 0 && details.length > 0 ? { borderColor: "var(--tertiary)" } : undefined}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder={t("report", "detailsPlaceholder")}
                      rows={5}
                    />
                  </label>
                  {shortfall > 0 && details.length > 0 ? <p className="error-text regular" style={{ marginTop: 6 }}>{fill(t("report", "detailsShortfall"), { n: shortfall })}</p> : null}
                </section>

                <section>
                  <SectionHeader title={t("report", "evidenceTitle")} trailing={t("report", "evidenceAuto")} />
                  <Card className="list">
                    <div className="list-row">
                      <Icon name="videocam" size={18} color="var(--primary)" />
                      <span className="grow">
                        <span className="t-label" style={{ display: "block", fontWeight: 600 }}>{t("report", "sessionLog")}</span>
                        <span className="t-caption muted">{data.target.rtcRoom}</span>
                      </span>
                      <Icon name="cloud-done" size={18} color="var(--tertiary)" />
                    </div>
                    {attached ? (
                      <div className="list-row">
                        <Icon name="image" size={18} color="var(--primary)" />
                        <span className="grow">
                          <span className="t-label clamp1" style={{ display: "block", fontWeight: 600 }}>{data.attachment.name}</span>
                          <span className="t-caption muted">
                            {data.attachment.size} • {t("report", "readyToSend")}
                          </span>
                        </span>
                        <button type="button" className="icon-btn muted" onClick={() => setAttached(false)} aria-label={t("common", "close")}>
                          <Icon name="close" size={18} />
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="list-row" onClick={() => setAttached(true)}>
                        <Icon name="add-photo-alternate" size={18} color="var(--primary)" />
                        <span className="t-caption grow">{t("report", "attachHint")}</span>
                        <Icon name="chevron-right" size={18} color="var(--outline)" />
                      </button>
                    )}
                  </Card>
                </section>

                <section>
                  <SectionHeader title={t("report", "protectionsTitle")} />
                  <p className="t-label muted" style={{ marginBottom: 12 }}>{t("report", "protectionsLead")}</p>
                  <Card className="list">
                    {data.protections.map((p) => {
                      const on = active[p.id];
                      return (
                        <div key={p.id} className="list-row">
                          <Icon name={p.icon} size={19} color={on ? "var(--primary)" : "var(--on-surface-variant)"} />
                          <span className="grow">
                            <span className="t-label" style={{ display: "block", fontWeight: 600 }}>{p.label}</span>
                            <span className="t-caption muted">{p.detail}</span>
                          </span>
                          <Switch checked={on} label={p.label} onChange={(v) => setToggles({ ...active, [p.id]: v })} />
                        </div>
                      );
                    })}
                  </Card>
                </section>

                <p className="row-top t-caption muted">
                  <Icon name="shield" size={15} />
                  {t("report", "legal")}
                </p>
              </div>

              <div className="footer-bar">
                <div className="footer-inner">
                  {error ? <ErrorNote>{error}</ErrorNote> : null}
                  <Button
                    full
                    busy={busy}
                    disabled={!canSubmit}
                    icon={canSubmit ? "send" : undefined}
                    label={reason === null ? t("report", "ctaReason") : shortfall > 0 ? fill(t("report", "ctaChars"), { n: shortfall }) : t("report", "cta")}
                    onClick={async () => {
                      setBusy(true);
                      setError(null);
                      try {
                        await api.submitReport({
                          sessionId: id,
                          reason: reason!,
                          details,
                          protections: Object.keys(active).filter((k) => active[k]),
                          attachment: attached,
                        });
                        setSent(true);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </div>
              </div>
            </>
          );
        }}
      </Loader>
    </div>
  );
}
