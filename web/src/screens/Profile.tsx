import { zoneLabel } from "@shared/dates";
import { Bell } from "../components/Bell";
import { Avatar, Button, Icon, Loader, LocaleToggle, Row, Section, TabHeader, type IconName } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";

export default function Profile() {
  const { t } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const query = useQuery((o) => api.getStudent(o));
  const settings = useQuery((o) => api.getSettings(o));

  return (
    <div className="screen">
      <TabHeader title={t("profile", "title")}>{wide ? null : <Bell />}</TabHeader>
      <Loader query={query} skeleton="detail" page>
        {(me) => {
          const rows: { icon: IconName; title: string; meta?: string; to: string }[] = [
            { icon: "person-outline", title: t("profile", "account"), meta: settings.data?.email, to: "/settings/account" },
            { icon: "translate", title: t("profile", "addLanguage"), to: "/onboarding?edit=1" },
            { icon: "favorite-border", title: t("profile", "savedTeachers"), to: "/discover?filter=saved" },
            {
              icon: "schedule",
              title: t("profile", "settingTimezone"),
              meta: settings.data ? zoneLabel(settings.data.timezone) : undefined,
              to: "/settings/timezone",
            },
            { icon: "notifications-none", title: t("profile", "settingNotifications"), to: "/settings/notifications" },
            { icon: "person-off", title: t("blocked", "title"), to: "/settings/blocked" },
            { icon: "help-outline", title: t("profile", "settingHelp"), to: "/settings/help" },
          ];
          const figures = [
            { value: me.lessonsTaken, label: t("profile", "lessonsTaken") },
            { value: me.minutesLearned, label: t("profile", "minutesLearned") },
            { value: me.streak, label: t("profile", "streakDays") },
          ];
          const pass = <PassFigure credits={me.passCredits} />;
          return (
            <div className="content">
              <div className="split">
                <div className="sections">
                  <header className="profile-head">
                    <Avatar name={me.name} uri={me.avatar ?? undefined} size={88} />
                    <div className="grow stack-sm">
                      <h2 className="t-heading">{me.name}</h2>
                      <p className="t-body muted">{[me.languages.join(", "), `${t("profile", "level")} ${me.level}`].filter(Boolean).join(" · ")}</p>
                    </div>
                  </header>
                  <div className="stats">
                    {figures.map((f) => (
                      <div key={f.label}>
                        <span className="t-title num block">{f.value}</span>
                        <span className="t-label muted">{f.label}</span>
                      </div>
                    ))}
                  </div>
                  {wide ? null : pass}
                  <Section title={t("profile", "settings")}>
                    {rows.map((r) => (
                      <Row key={r.to} to={r.to} lead={<Icon name={r.icon} size={24} color="var(--on-surface-variant)" />} title={r.title} meta={r.meta} />
                    ))}
                    {wide ? null : (
                      <Row lead={<Icon name="language" size={24} color="var(--on-surface-variant)" />} title={w("language")} trailing={<LocaleToggle />} />
                    )}
                    <Row
                      to={me.isTeacher ? "/schedule" : "/apply"}
                      lead={<Icon name="school" size={24} color="var(--primary)" />}
                      title={t("profile", me.isTeacher ? "teacherSpace" : "teachTitle")}
                      meta={t("profile", me.isTeacher ? "teacherSpaceHint" : "teachHint")}
                    />
                  </Section>
                </div>
                {wide ? <aside className="aside-sticky">{pass}</aside> : null}
              </div>
            </div>
          );
        }}
      </Loader>
    </div>
  );
}

/** Credits are bought here, on the website, and never in the app. */
function PassFigure({ credits }: { credits: number }) {
  const { t } = useI18n();
  const w = useWebT();
  return (
    <section className="stack items-start">
      <div>
        <h2 className="t-label muted">{t("profile", "credits")}</h2>
        <p className="t-display num">{credits}</p>
        <p className="t-label muted">{t("profile", "billingBody")}</p>
      </div>
      <Button label={w("buyCredits")} to="/pass" />
      <Button variant="link" label={w("purchases")} to="/pass/history" />
    </section>
  );
}
