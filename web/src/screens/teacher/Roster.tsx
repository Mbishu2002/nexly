import { useState } from "react";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Chip, Empty, Icon, Loader, ProgressBar, SectionHeader } from "../../components/ui";
import { api, type RosterStatus } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { Link, navigate } from "../../lib/router";

const statusTone: Record<RosterStatus, "primary" | "secondary" | "tertiary" | "neutral"> = {
  active: "tertiary",
  pending: "secondary",
  new: "primary",
  inactive: "neutral",
};

export default function Roster() {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const filters = useQuery((o) => api.listRosterFilters(o));
  const learners = useQuery((o) => api.listLearners({ ...o, status: filter, query }), [filter, query]);
  const resources = useQuery((o) => api.listTeacherResources(o));
  // Their public profile on this site, where new learners sign up and book.
  const inviteLink = profile.data ? `${location.origin}/t/${profile.data.id}` : null;

  // Straight into the conversation when one exists, else the learner file.
  const openChat = async (learnerId: string) => {
    const detail = await api.getLearner(learnerId, { locale }).catch(() => null);
    navigate(detail?.threadId ? `/chat/${detail.threadId}` : `/student/${learnerId}`);
  };

  const copy = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="screen">
      <TeacherHeader title={t("roster", "header")} />
      <div className="content content-tight">
        <p className="t-caption muted">
          {profile.data?.learners ?? "…"} {t("roster", "lead")}
        </p>

        <div className="split">
          <div className="stack-lg">
            <div className="stack">
              <label className="pill-input">
                <Icon name="search" size={19} />
                <span className="sr">{t("roster", "searchPlaceholder")}</span>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("roster", "searchPlaceholder")} />
              </label>
              <Loader query={filters}>
                {(list) => (
                  <div className="chips-scroll" role="group" aria-label={t("roster", "listTitle")}>
                    {list.map((f) => (
                      <Chip key={f.id} label={`${f.label} (${f.count})`} selected={filter === f.id} onClick={() => setFilter(f.id)} />
                    ))}
                  </div>
                )}
              </Loader>
            </div>

            <section>
              <SectionHeader title={t("roster", "listTitle")} trailing={t("roster", "sortUrgency")} />
              <Loader query={learners}>
                {(list) =>
                  list.length === 0 ? (
                    <Empty icon="group-off">{t("roster", "empty")}</Empty>
                  ) : (
                    <div className="agenda">
                      {list.map((l) => (
                        <div key={l.id} className="agenda-row learner-row">
                          <Link to={`/student/${l.id}`} className="agenda-main plain-link">
                            <Avatar name={l.name} size={44} />
                            <span className="grow stack-sm">
                              <span className="row gap-sm">
                                <span className="t-subheading clamp1">
                                  {l.flag} {l.name}
                                </span>
                                <Chip label={l.statusLabel} tone={statusTone[l.status]} />
                              </span>
                              <span className="t-caption muted clamp1">{l.course}</span>
                              <span className="row gap-xs t-caption">
                                <Icon name={l.whenIcon} size={15} color="var(--primary)" />
                                <span className="semibold">{l.when}</span>
                                <span className="muted">· {l.progressLabel}</span>
                              </span>
                              {l.progress !== undefined ? (
                                <span className="row gap-sm learner-progress">
                                  <ProgressBar value={l.progress} />
                                  <span className="t-micro c-primary num">{Math.round(l.progress * 100)}%</span>
                                </span>
                              ) : null}
                              {l.note ? (
                                <span className="row-top gap-xs t-caption muted">
                                  <Icon name={l.noteKind === "audio" ? "mic" : l.noteKind === "goal" ? "celebration" : l.noteKind === "info" ? "info" : "edit-note"} size={15} />
                                  <span className="grow clamp2">{l.note}</span>
                                </span>
                              ) : null}
                              {l.attachment ? (
                                <span className="row gap-xs t-caption">
                                  <Icon name="play-circle-outline" size={15} color="var(--primary)" />
                                  <span className="clamp1">{l.attachment.label}</span>
                                  <span className="muted">· {l.attachment.duration}</span>
                                </span>
                              ) : null}
                            </span>
                          </Link>
                          <div className="agenda-actions learner-actions">
                            <Button
                              variant="link"
                              label={l.status === "inactive" ? t("roster", "friendlyMessage") : t("roster", "chatHomework")}
                              onClick={() => openChat(l.id)}
                            />
                            {l.attachment ? <Button variant="link" className="quiet" label={t("roster", "rate")} to={`/student/${l.id}`} /> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                }
              </Loader>
            </section>
          </div>

          <aside className="aside-sticky">
            <div className="well">
              <span className="row-top">
                <Icon name="add-link" size={19} color="var(--primary)" />
                <span className="grow">
                  <span className="t-subheading block">{t("roster", "inviteTitle")}</span>
                  <span className="t-caption muted">{t("roster", "inviteBody")}</span>
                </span>
              </span>
              <span className="band band-lowest">
                <span className="t-caption muted clamp1 grow">{inviteLink ?? "…"}</span>
                <Button variant="tonal" label={copied ? t("common", "copied") : t("common", "copy")} icon={copied ? "check" : "content-copy"} disabled={!inviteLink} onClick={copy} />
              </span>
              {copied ? (
                <span className="ok-note" role="status">
                  <Icon name="check-circle" size={14} color="var(--tertiary)" />
                  {t("roster", "inviteCopied")}
                </span>
              ) : null}
            </div>

            <section>
              <SectionHeader title={t("roster", "resourcesTitle")} trailing={t("roster", "resourcesHint")} />
              <Loader query={resources}>
                {(list) => (
                  <div className="group">
                    {list.map((r) => (
                      <Link key={r.id} to="/teacher-library" className="list-row">
                        <Icon name={r.icon} size={19} color="var(--primary)" />
                        <span className="grow">
                          <span className="t-body block">{r.title}</span>
                          <span className="t-caption muted">{r.hint}</span>
                        </span>
                        <Icon name="chevron-right" size={19} color="var(--outline)" />
                      </Link>
                    ))}
                  </div>
                )}
              </Loader>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
