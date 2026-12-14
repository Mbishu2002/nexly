import { useState } from "react";
import { AssetVideo } from "../components/AssetVideo";
import { AppBar, Button, Card, Chip, ErrorNote, Icon, Loader, SectionHeader, Success } from "../components/ui";
import { api, type Application } from "../lib/api";
import { pickFile, uploadFile } from "../lib/files";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

/* Becoming a teacher: intro video, identity, languages, the charter. */
export default function Apply() {
  const { t } = useI18n();
  const query = useQuery((o) => api.getApplication(o));
  const [charter, setCharter] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (submitted) {
    return (
      <Success icon={<Icon name="how-to-reg" size={38} />} tone="primary" title={t("apply", "doneTitle")} body={t("apply", "doneBody")}>
        <Button full label={t("apply", "doneCta")} icon="school" to="/schedule" />
        <Button full variant="text" label={t("common", "back")} to="/profile" />
      </Success>
    );
  }

  return (
    <div className="screen">
      <AppBar
        title={t("apply", "title")}
        fallback="/profile"
        trailing={
          <Link to="/settings/help" className="icon-btn muted" aria-label={t("profile", "settingHelp")}>
            <Icon name="help-outline" size={21} />
          </Link>
        }
      />
      <Loader query={query}>
        {(app) => (
          <div className="content">
            <div className="split">
              <div className="stack-lg">
                <Card className="stack tint-primary">
                  <span className="row">
                    <Icon name="verified-user" size={19} color="var(--on-primary-container)" />
                    <span className="t-subheading grow">{t("apply", "pitchTitle")}</span>
                    <Chip label={t("apply", "pitchTag")} tone="secondary" />
                  </span>
                  <p className="t-caption" style={{ color: "var(--primary-fixed)" }}>{t("apply", "pitchBody")}</p>
                </Card>

                <section>
                  <SectionHeader title={t("apply", "videoTitle")} trailing={t("common", "required")} />
                  <VideoCard app={app} onChanged={query.refetch}>
                    <div className="band band-secondary stack" style={{ alignItems: "stretch", padding: 12 }}>
                      <span className="row t-micro">
                        <Icon name="tips-and-updates" size={16} />
                        {t("apply", "guidanceTitle")}
                      </span>
                      {app.guidance.map((g, i) => (
                        <span key={i} className="row-top t-caption">
                          <span className="chip" style={{ background: "rgba(0,0,0,.08)", padding: "3px 7px" }}>{i + 1}</span>
                          <span>{g}</span>
                        </span>
                      ))}
                    </div>
                  </VideoCard>
                </section>

                <section>
                  <SectionHeader title={t("apply", "identityTitle")} trailing={t("apply", "verifiedBadge")} />
                  <Card className="list">
                    {app.docs.map((d) => (
                      <div key={d.id} className="list-row">
                        <Icon name={d.icon} size={19} color="var(--primary)" />
                        <span className="grow">
                          <span className="t-label" style={{ display: "block", fontWeight: 600 }}>{d.title}</span>
                          <span className="t-caption muted">{d.hint}</span>
                        </span>
                        {d.verified ? <Chip label={t("apply", "verified")} tone="tertiary" icon="verified" /> : <Icon name="edit" size={17} color="var(--outline)" />}
                      </div>
                    ))}
                  </Card>
                  <p className="row-top t-caption muted" style={{ marginTop: 8 }}>
                    <Icon name="lock" size={14} />
                    {t("apply", "encryptionNote")}
                  </p>
                </section>

                <section>
                  <SectionHeader title={t("apply", "languagesTitle")} trailing={t("apply", "targetedVisibility")} />
                  <Card className="stack">
                    {app.languages.map((l) => (
                      <span key={l.name} className="row">
                        <Icon name="translate" size={18} color="var(--primary)" />
                        <span className="t-label grow" style={{ fontWeight: 600 }}>{l.name}</span>
                        <Chip label={l.level} tone="tertiary" />
                      </span>
                    ))}
                    <hr style={{ border: 0, borderTop: "1px solid var(--outline-variant)", margin: 0, width: "100%" }} />
                    <span className="t-micro muted">{t("apply", "basinsTitle")}</span>
                    <div className="row-wrap">
                      {app.basins.map((b) => (
                        <Chip key={b} label={b} icon="location-on" />
                      ))}
                    </div>
                  </Card>
                </section>
              </div>

              <aside className="aside-sticky">
                <section>
                  <div className="section-header">
                    <div>
                      <h2 className="t-subheading">{t("apply", "progressTitle")}</h2>
                      <p className="t-caption muted">{t("apply", "progressStep")}</p>
                    </div>
                    <Chip label={t("apply", "progressPercent")} tone="primary" />
                  </div>
                  <ol className="steps">
                    {app.steps.map((st, i) => (
                      <li key={st.label} className={`step${st.done ? " done" : ""}${st.current ? " current" : ""}`} aria-current={st.current ? "step" : undefined}>
                        <span className="step-dot">{st.done ? <Icon name="check" size={13} /> : i + 1}</span>
                        <span className="t-micro">{st.label}</span>
                      </li>
                    ))}
                  </ol>
                </section>

                <section>
                  <SectionHeader title={t("apply", "charterTitle")} trailing={t("apply", "charterTag")} />
                  <button type="button" className={`choice${charter ? " on" : ""}`} aria-pressed={charter} onClick={() => setCharter((v) => !v)} style={{ flexDirection: "column", alignItems: "stretch", borderRadius: "var(--r-xl)" }}>
                    <span className="row">
                      <span className="checkbox">{charter ? <Icon name="check" size={14} /> : null}</span>
                      <span className="t-label grow" style={{ fontWeight: 600 }}>{t("apply", "charterAccept")}</span>
                    </span>
                    <span className="t-caption muted">{t("apply", "charterBody")}</span>
                  </button>
                </section>

                <div className="footer-bar inline-wide">
                  <div className="footer-inner">
                    {submitError ? <ErrorNote>{submitError}</ErrorNote> : null}
                    <Button
                      full
                      busy={busy}
                      label={charter ? t("apply", "cta") : t("apply", "ctaEmpty")}
                      icon={charter ? "send" : undefined}
                      disabled={!charter || !app.video.assetId}
                      onClick={async () => {
                        setSubmitError(null);
                        setBusy(true);
                        try {
                          await api.submitApplication();
                          setSubmitted(true);
                        } catch (e) {
                          setSubmitError(e instanceof Error ? e.message : String(e));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </Loader>
    </div>
  );
}

/** The intro video: pick a file, upload straight to storage, attach it,
 *  and play it back from the signed URL. */
function VideoCard({ app, onChanged, children }: { app: Application; onChanged: () => void; children: React.ReactNode }) {
  const { t, locale } = useI18n();
  const [watching, setWatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assetId = app.video.assetId ?? null;

  const pick = async () => {
    setError(null);
    const file = await pickFile("video/*");
    if (!file) return;
    setBusy(true);
    try {
      const asset = await uploadFile("lesson_intro", file);
      await api.attachApplicationVideo({ assetId: asset.id }, { locale });
      setWatching(false);
      onChanged();
    } catch {
      setError(t("apply", "uploadError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="stack">
      {assetId && watching ? (
        <AssetVideo assetId={assetId} errorLabel={t("course", "playError")} />
      ) : (
        <div className="row" style={{ gap: 12 }}>
          <span className="play">
            <Icon name={assetId ? "play-arrow" : "videocam"} size={26} />
          </span>
          <span className="grow stack-sm">
            {assetId ? (
              <>
                <span className="t-subheading">{app.video.duration}</span>
                <span className="row-wrap">
                  {app.video.quality ? <Chip label={app.video.quality} icon="videocam" /> : null}
                  {app.video.audio ? <Chip label={app.video.audio} icon="mic" /> : null}
                </span>
              </>
            ) : (
              <span className="t-label muted">{busy ? t("apply", "uploading") : t("apply", "noVideo")}</span>
            )}
          </span>
        </div>
      )}
      {children}
      {assetId ? (
        <span className="row">
          <Icon name="check-circle" size={17} color="var(--tertiary)" />
          <span className="grow">
            <span className="t-micro clamp1" style={{ display: "block" }}>{app.video.file}</span>
            <span className="t-caption muted">{app.video.size}</span>
          </span>
        </span>
      ) : null}
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <div className="btn-row">
        {assetId ? <Button variant="outlined" label={t("apply", "watch")} icon="visibility" onClick={() => setWatching((w) => !w)} /> : null}
        <Button
          variant={assetId ? "outlined" : "filled"}
          busy={busy}
          label={busy ? t("apply", "uploading") : assetId ? t("apply", "replace") : t("apply", "upload")}
          icon={assetId ? "sync" : "upload"}
          onClick={pick}
        />
      </div>
    </Card>
  );
}
