import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Card, Chip, Icon, Loader, Rating, SectionHeader, type IconName } from "../../components/ui";
import { api } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { Link } from "../../lib/router";

export default function TeacherMe() {
  const { t } = useI18n();
  const profile = useQuery((o) => api.getTeacherProfile(o));
  const application = useQuery((o) => api.getApplication(o));

  // Rows with a web destination are links; the rest are informational, as in the app.
  const settings: { icon: IconName; label: string; hint?: string; to?: string }[] = [
    { icon: "storefront", label: t("teacherProfile", "settingVisibility"), hint: t("teacherProfile", "settingVisibilityHint") },
    { icon: "payments", label: t("teacherProfile", "settingRates"), hint: t("teacherProfile", "settingRatesHint") },
    { icon: "schedule", label: t("profile", "settingTimezone"), hint: t("profile", "settingTimezoneHint"), to: "/settings/timezone" },
    { icon: "gavel", label: t("teacherProfile", "settingCharter"), hint: t("teacherProfile", "settingCharterHint") },
    { icon: "flag", label: t("teacherProfile", "settingReports") },
    { icon: "help-outline", label: t("teacherProfile", "settingSupport"), to: "/settings/help" },
  ];

  return (
    <div className="screen">
      <TeacherHeader title={t("teacherProfile", "header")} />
      <div className="content content-tight">
        <div className="split">
          <div className="stack-lg">
            <Loader query={profile}>
              {(me) => (
                <>
                  <Card className="row" >
                    <Avatar name={me.name} size={64} />
                    <div className="grow stack-sm">
                      <div className="row">
                        <h2 className="t-heading clamp1">{me.name}</h2>
                        <Icon name="verified" size={17} color="var(--primary)" label="verified" />
                      </div>
                      <Rating value={me.rating} count={me.reviews} />
                      <div><Chip label={me.badge} tone="tertiary" icon="verified" /></div>
                    </div>
                  </Card>
                  <div className="kpis">
                    {[
                      { icon: "hourglass-top", value: `${me.hoursThisMonth}h`, label: t("teacherProfile", "thisMonth") },
                      { icon: "group", value: `${me.learners}`, label: t("teacherProfile", "learners") },
                      { icon: "star", value: `${me.rating}`, label: t("teacherProfile", "avgRating") },
                    ].map((st) => (
                      <div key={st.label} className="kpi" style={{ alignItems: "center", textAlign: "center" }}>
                        <Icon name={st.icon} size={19} color="var(--primary)" />
                        <span className="t-heading">{st.value}</span>
                        <span className="t-caption muted">{st.label}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Loader>

            <Loader query={application}>
              {(app) => (
                <>
                  <section>
                    <SectionHeader title={t("teacherProfile", "languagesTitle")} trailing={t("teacherProfile", "searchVisibility")} />
                    {app.languages.length ? (
                    <Card className="list">
                      {app.languages.map((l) => (
                        <div key={l.name} className="list-row">
                          <Icon name="record-voice-over" size={18} color="var(--primary)" />
                          <span className="t-body grow">{l.name}</span>
                          <Chip label={l.level} tone="tertiary" />
                        </div>
                      ))}
                    </Card>
                    ) : null}
                  </section>
                  <section>
                    <SectionHeader title={t("teacherProfile", "verificationTitle")} trailing={t("teacherProfile", "badgeActive")} />
                    {app.docs.length ? (
                    <Card className="list">
                      {app.docs.map((d) => (
                        <div key={d.id} className="list-row">
                          <Icon name={d.icon} size={19} color="var(--primary)" />
                          <div className="grow">
                            <p className="t-label" style={{ fontWeight: 600 }}>{d.title}</p>
                            <p className="t-caption muted">{d.hint}</p>
                          </div>
                          {d.verified ? <Icon name="verified" size={17} color="var(--tertiary)" label="verified" /> : null}
                        </div>
                      ))}
                    </Card>
                    ) : null}
                    <div style={{ marginTop: 8 }}>
                      <Button variant="text" icon="assignment" label={t("teacherProfile", "reviewApplication")} to="/apply" />
                    </div>
                  </section>
                </>
              )}
            </Loader>
          </div>

          <aside className="aside-sticky">
            <Card to="/teacher-content" className="row">
              <Icon name="video-library" size={20} color="var(--primary)" />
              <div className="grow">
                <p className="t-body" style={{ fontWeight: 600 }}>{t("teacherContent", "title")}</p>
                <p className="t-caption muted">{t("teacherContent", "entry")}</p>
              </div>
              <Icon name="chevron-right" size={19} color="var(--outline)" />
            </Card>

            <section>
              <SectionHeader title={t("profile", "settings")} />
              <Card className="list">
                {settings.map((item) => {
                  const body = (
                    <>
                      <Icon name={item.icon} size={19} color="var(--on-surface-variant)" />
                      <div className="grow">
                        <p className="t-body">{item.label}</p>
                        {item.hint ? <p className="t-caption muted">{item.hint}</p> : null}
                      </div>
                      {item.to ? <Icon name="chevron-right" size={19} color="var(--outline)" /> : null}
                    </>
                  );
                  return item.to ? (
                    <Link key={item.label} to={item.to} className="list-row">{body}</Link>
                  ) : (
                    <div key={item.label} className="list-row">{body}</div>
                  );
                })}
              </Card>
            </section>

            <Button variant="outlined" full icon="swap-horiz" label={t("teacherProfile", "switchToLearner")} to="/discover" />
          </aside>
        </div>
      </div>
    </div>
  );
}
