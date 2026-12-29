import { zoneLabel } from "@shared/dates";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Callout, Icon, Loader, Row, Section, type IconName } from "../../components/ui";
import { api } from "../../lib/api";
import { useQuery, useWide } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { useWebT } from "../../lib/webStrings";

export default function TeacherMe() {
  const { t } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const query = useQuery((o) => api.getTeacherProfile(o));
  const settings = useQuery((o) => api.getSettings(o));

  const groups: { title: string; rows: { icon: IconName; title: string; meta?: string; to: string }[] }[] = [
    {
      title: t("teacherProfile", "teachingTitle"),
      rows: [
        { icon: "edit", title: t("teacherEdit", "title"), meta: t("teacherEdit", "entry"), to: "/me/edit" },
        { icon: "video-library", title: t("teacherContent", "title"), meta: t("teacherContent", "entry"), to: "/teacher-content" },
        { icon: "folder-open", title: t("teacherLibrary", "title"), meta: t("teacherLibrary", "entry"), to: "/teacher-library" },
      ],
    },
    {
      title: t("profile", "settings"),
      rows: [
        { icon: "person-outline", title: t("profile", "account"), meta: settings.data?.email, to: "/settings/account" },
        { icon: "schedule", title: t("profile", "settingTimezone"), meta: settings.data ? zoneLabel(settings.data.timezone) : undefined, to: "/settings/timezone" },
        { icon: "notifications-none", title: t("profile", "settingNotifications"), to: "/settings/notifications" },
        { icon: "person-off", title: t("blocked", "title"), to: "/settings/blocked" },
        { icon: "help-outline", title: t("profile", "settingHelp"), to: "/settings/help" },
        { icon: "swap-horiz", title: w("learnerSpace"), to: "/discover" },
      ],
    },
  ];

  return (
    <div className="screen">
      <TeacherHeader title={t("teacherProfile", "header")} />
      <Loader query={query} skeleton="detail" page>
        {(me) => {
          const figures = [
            { value: `${me.hoursThisMonth} h`, label: t("teacherProfile", "thisMonth") },
            { value: me.learners, label: t("teacherProfile", "learners") },
            ...(me.reviews ? [{ value: me.rating.toFixed(1), label: `${t("teacherProfile", "avgRating")} (${me.reviews})` }] : []),
          ];
          const page = (
            <section className="stack items-start">
              <div className="stats">
                {figures.map((f) => (
                  <div key={f.label}>
                    <span className="t-title num block">{f.value}</span>
                    <span className="t-label muted">{f.label}</span>
                  </div>
                ))}
              </div>
              <Button variant="link" label={t("teacherProfile", "seePublic")} to={`/teacher/${me.id}`} />
            </section>
          );
          return (
            <div className="content">
              <div className="split">
                <div className="sections">
                  <header className="profile-head">
                    <Avatar name={me.name} uri={me.avatar ?? undefined} size={88} />
                    <div className="grow stack-sm">
                      <h2 className="t-heading">{me.name}</h2>
                      {me.badge ? <p className="t-body muted">{me.badge}</p> : null}
                    </div>
                  </header>
                  {me.listed ? null : (
                    <Callout icon="visibility-off" action={<Button variant="link" label={t("teacherProfile", "fixListing")} to="/me/edit" />}>
                      {t("teacherProfile", me.hidden ? "hiddenNote" : "unlistedNote")}
                    </Callout>
                  )}
                  {wide ? null : page}
                  {groups.map((g) => (
                    <Section key={g.title} title={g.title}>
                      {g.rows.map((r) => (
                        <Row key={r.to} to={r.to} lead={<Icon name={r.icon} size={24} color="var(--on-surface-variant)" />} title={r.title} meta={r.meta} />
                      ))}
                    </Section>
                  ))}
                </div>
                {wide ? <aside className="aside-sticky">{page}</aside> : null}
              </div>
            </div>
          );
        }}
      </Loader>
    </div>
  );
}
