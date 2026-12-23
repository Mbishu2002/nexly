import { Avatar, Button, Chip, Icon, Loader, LocaleToggle, SectionHeader, TabHeader, type IconName } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { useWebT } from "../lib/webStrings";

export default function Profile() {
  const { t, isDeviceDefault } = useI18n();
  const w = useWebT();
  const query = useQuery((o) => api.getStudent(o));
  const settingsQuery = useQuery((o) => api.getSettings(o));
  const prefs = settingsQuery.data?.notifications;

  return (
    <div className="screen">
      <TabHeader title={t("profile", "title")}>
        <Link to="/settings/account" className="icon-btn muted" aria-label={t("profile", "account")}>
          <Icon name="settings" />
        </Link>
      </TabHeader>

      <Loader query={query}>
        {(student) => {
          const settings: { icon: IconName; label: string; hint?: string; to: string }[] = [
            { icon: "translate", label: t("profile", "settingLanguages"), hint: student.languages.join(", "), to: "/onboarding?edit=1" },
            {
              icon: "notifications",
              label: t("profile", "settingNotifications"),
              hint: prefs
                ? [prefs.messages && t("settings", "nMessages"), prefs.reminders && t("settings", "nReminders"), prefs.marketing && t("settings", "nMarketing")]
                    .filter(Boolean)
                    .join(", ") || undefined
                : undefined,
              to: "/settings/notifications",
            },
            { icon: "schedule", label: t("profile", "settingTimezone"), hint: settingsQuery.data?.timezone.replace(/_/g, " "), to: "/settings/timezone" },
            { icon: "shield", label: t("profile", "settingSafety"), to: "/settings/help?topic=safety" },
            { icon: "help-outline", label: t("profile", "settingHelp"), to: "/settings/help" },
            { icon: "person-outline", label: t("profile", "account"), hint: settingsQuery.data?.email, to: "/settings/account" },
          ];

          return (
            <div className="content">
              <div className="split">
                <div className="stack-lg">
                  <div className="row gap-lg">
                    <Avatar name={student.name} size={64} />
                    <div className="grow stack-sm">
                      <h2 className="t-title">{student.name}</h2>
                      <div className="row-wrap">
                        <Chip label={`${t("profile", "level")} ${student.level}`} tone="primary" />
                        <Chip label={`${student.passCredits} ${t("profile", "credits")}`} tone="secondary" icon="bolt" />
                      </div>
                    </div>
                  </div>

                  <div className="group figures">
                    {(
                      [
                        { icon: "local-fire-department", value: student.streak, label: t("profile", "streakDays") },
                        { icon: "timer", value: student.minutesLearned, label: t("profile", "minutesLearned") },
                        { icon: "school", value: student.lessonsTaken, label: t("profile", "lessonsTaken") },
                      ] as const
                    ).map((st) => (
                      <div key={st.label} className="figure">
                        <Icon name={st.icon} size={20} color="var(--primary)" />
                        <span className="t-title num">{st.value}</span>
                        <span className="t-caption muted">{st.label}</span>
                      </div>
                    ))}
                  </div>

                  <section>
                    <SectionHeader title={t("profile", "settings")} />
                    <div className="group">
                      {settings.map((item) => (
                        <Link key={item.label} to={item.to} className="list-row">
                          <Icon name={item.icon} size={20} color="var(--on-surface-variant)" />
                          <span className="grow">
                            <span className="t-body block">{item.label}</span>
                            {item.hint ? <span className="t-caption muted clamp1 block">{item.hint}</span> : null}
                          </span>
                          <Icon name="chevron-right" size={20} color="var(--outline)" />
                        </Link>
                      ))}
                      <div className="list-row">
                        <Icon name="language" size={20} color="var(--on-surface-variant)" />
                        <span className="grow">
                          <span className="t-body block">{t("profile", "appLanguage")}</span>
                          <span className="t-caption muted">
                            {isDeviceDefault ? t("profile", "appLanguageDevice") : t("profile", "appLanguageChosen")}
                          </span>
                        </span>
                        <LocaleToggle />
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="aside-sticky">
                  {/* The website is where Pass credits are bought (never in the app). */}
                  <div className="panel">
                    <div className="stack-sm">
                      <span className="row">
                        <Icon name="account-balance-wallet" size={20} color="var(--tertiary)" />
                        <span className="t-subheading">{t("profile", "billingTitle")}</span>
                      </span>
                      <p className="t-label muted">
                        {student.passCredits} {t("profile", "credits")}
                      </p>
                    </div>
                    <Button full label={w("buyCredits")} icon="confirmation-number" to="/pass" />
                    <hr className="divider" />
                    <Button variant="text" full label={t("profile", "becomeTeacher")} icon="school" to="/apply" />
                  </div>
                </aside>
              </div>
            </div>
          );
        }}
      </Loader>
    </div>
  );
}
