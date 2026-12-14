import { useState } from "react";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Card, Chip, Empty, Icon, Loader, ProgressBar, SectionHeader } from "../../components/ui";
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
          {profile.data?.learners ?? "—"} {t("roster", "lead")}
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
                    <div className="grid grid-2">
                      {list.map((l) => (
                        <Card key={l.id} className="stack" >
                          <Link to={`/student/${l.id}`} className="row" style={{ gap: 12, color: "inherit", textDecoration: "none" }}>
                            <Avatar name={l.name} size={46} />
                            <span className="grow">
                              <span className="row">
                                <span className="t-subheading clamp1">
                                  {l.flag} {l.name}
                                </span>
                                <Chip label={l.statusLabel} tone={statusTone[l.status]} />
                              </span>
                              <span className="t-caption muted">{l.course}</span>
                            </span>
                          </Link>
                          <span className="row t-micro">
                            <Icon name={l.whenIcon} size={15} color="var(--primary)" />
                            <span className="grow">{l.when}</span>
                            <span className="muted regular">{l.progressLabel}</span>
                          </span>
                          {l.progress !== undefined ? (
                            <span className="stack-sm">
                              <span className="row t-micro" style={{ justifyContent: "space-between" }}>
                                <span className="muted regular">{t("roster", "phoneticProgress")}</span>
                                <span style={{ color: "var(--primary)" }}>{Math.round(l.progress * 100)}%</span>
                              </span>
                              <ProgressBar value={l.progress} />
                            </span>
                          ) : null}
                          {l.note ? (
                            <span
                              className="band t-caption muted"
                              style={{ alignItems: "flex-start", background: l.noteKind === "goal" ? "var(--secondary-fixed)" : l.noteKind === "info" ? "var(--surface-high)" : "var(--surface-low)" }}
                            >
                              <Icon name={l.noteKind === "audio" ? "mic" : l.noteKind === "goal" ? "celebration" : l.noteKind === "info" ? "info" : "edit-note"} size={15} />
                              <span className="grow">{l.note}</span>
                            </span>
                          ) : null}
                          {l.attachment ? (
                            <span className="band band-neutral">
                              <span className="play play-sm">
                                <Icon name="play-arrow" size={16} />
                              </span>
                              <span className="grow">
                                <span className="t-micro clamp1" style={{ display: "block" }}>{l.attachment.label}</span>
                                <span className="t-caption muted">{l.attachment.duration}</span>
                              </span>
                              <Button variant="text" label={t("roster", "rate")} icon="rate-review" to={`/student/${l.id}`} />
                            </span>
                          ) : null}
                          <div className="btn-row" style={{ marginTop: "auto" }}>
                            <Button variant="outlined" label={t("roster", "folder")} icon="folder-shared" to={`/student/${l.id}`} />
                            <Button
                              label={l.status === "inactive" ? t("roster", "friendlyMessage") : t("roster", "chatHomework")}
                              icon={l.status === "inactive" ? "mail" : "chat"}
                              onClick={() => openChat(l.id)}
                            />
                          </div>
                        </Card>
                      ))}
                    </div>
                  )
                }
              </Loader>
            </section>
          </div>

          <aside className="aside-sticky">
            <Card className="stack">
              <span className="row-top">
                <Icon name="add-link" size={19} color="var(--primary)" />
                <span className="grow">
                  <span className="t-subheading" style={{ display: "block" }}>{t("roster", "inviteTitle")}</span>
                  <span className="t-caption muted">{t("roster", "inviteBody")}</span>
                </span>
              </span>
              <span className="band band-neutral">
                <span className="t-caption muted clamp1 grow">{inviteLink ?? "…"}</span>
                <Button variant="tonal" label={copied ? t("common", "copied") : t("common", "copy")} icon={copied ? "check" : "content-copy"} disabled={!inviteLink} onClick={copy} />
              </span>
              {copied ? (
                <span className="ok-note" role="status">
                  <Icon name="check-circle" size={14} color="var(--tertiary)" />
                  {t("roster", "inviteCopied")}
                </span>
              ) : null}
            </Card>

            <section>
              <SectionHeader title={t("roster", "resourcesTitle")} trailing={t("roster", "resourcesHint")} />
              <Loader query={resources}>
                {(list) => (
                  <Card className="list">
                    {list.map((r) => (
                      <Link key={r.id} to="/teacher-library" className="list-row">
                        <Icon name={r.icon} size={19} color="var(--primary)" />
                        <span className="grow">
                          <span className="t-body" style={{ display: "block" }}>{r.title}</span>
                          <span className="t-caption muted">{r.hint}</span>
                        </span>
                        <Icon name="chevron-right" size={19} color="var(--outline)" />
                      </Link>
                    ))}
                  </Card>
                )}
              </Loader>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
