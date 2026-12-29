import { useEffect, useState } from "react";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Chip, Empty, Icon, Loader, Status } from "../../components/ui";
import { api, type RosterStatus } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { Link, navigate } from "../../lib/router";

/* Say nothing for someone learning regularly: that is the normal state. */
const TONE: Record<RosterStatus, "good" | "soon" | "neutral" | null> = { active: null, pending: "soon", new: "good", inactive: "neutral" };

export default function Roster() {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState("all");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(id);
  }, [input]);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const filters = useQuery((o) => api.listRosterFilters(o));
  const learners = useQuery((o) => api.listLearners({ ...o, status: filter, query: search }), [filter, search], { keep: true });

  // Straight into the conversation when one exists, else the learner's page.
  const openChat = async (id: string) => {
    const detail = await api.getLearner(id, { locale }).catch(() => null);
    navigate(detail?.threadId ? `/chat/${detail.threadId}` : `/student/${id}`);
  };
  // The public page, where new learners sign up and book.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/t/${profile.data!.id}`);
      setCopied(true);
    } catch {
      // The browser refused: opening the page shows its address.
      navigate(`/teacher/${profile.data!.id}`);
    }
  };

  return (
    <div className="screen">
      <TeacherHeader
        title={t("roster", "header")}
        action={<Button variant="link" disabled={!profile.data} icon={copied ? "check" : undefined} label={t("roster", copied ? "inviteCopied" : "invite")} onClick={copy} />}
      />
      <div className="content content-tight">
        <label className="pill-input">
          <Icon name="search" size={20} />
          <span className="sr">{t("roster", "searchPlaceholder")}</span>
          <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("roster", "searchPlaceholder")} />
        </label>
        <Loader query={filters} skeleton="chips">
          {(list) => (
            <div className="chips-scroll" role="group" aria-label={t("roster", "header")}>
              {list.map((f) => (
                <Chip key={f.id} label={`${f.label} (${f.count})`} selected={filter === f.id} onClick={() => setFilter(f.id)} />
              ))}
            </div>
          )}
        </Loader>
        <Loader query={learners}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="group-off">{t("roster", "empty")}</Empty>
            ) : (
              <div className="agenda">
                {list.map((l) => (
                  <div key={l.id} className="agenda-row">
                    <Link to={`/student/${l.id}`} className="agenda-main plain-link">
                      <Avatar name={l.name} uri={l.avatar ?? undefined} size={56} />
                      <span className="grow stack-sm gap-2xs">
                        <span className="row gap-md">
                          <span className="t-subheading clamp1">{l.name}</span>
                          {TONE[l.status] ? <Status label={l.statusLabel} tone={TONE[l.status]!} /> : null}
                        </span>
                        <span className="t-label muted clamp1">
                          {l.when} · {l.progressLabel}
                        </span>
                        {l.note ? <span className="t-label muted clamp1">{l.note}</span> : null}
                      </span>
                    </Link>
                    <div className="agenda-actions">
                      <Button variant="link" label={t("common", "message")} onClick={() => openChat(l.id)} />
                    </div>
                  </div>
                ))}
              </div>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
