import { useEffect, useState } from "react";
import { TeacherCard } from "../components/TeacherCard";
import { Chip, Empty, Icon, Loader, LocaleToggle, SectionHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

export default function Discover() {
  const { t } = useI18n();
  const wide = useWide();
  const [filter, setFilter] = useState("all");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  // Search is server-side; wait for a pause in typing before asking.
  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(id);
  }, [input]);

  // Filter ids are stable across locales, so switching language keeps results.
  const filters = useQuery((o) => api.listDiscoveryFilters(o));
  const teachers = useQuery((o) => api.listTeachers({ ...o, query: search, filter }), [search, filter]);

  return (
    <div className="screen">
      {wide ? null : (
        <header className="tabheader">
          <span className="brand" style={{ color: "var(--on-surface)" }}>
            <img src="/mark.png" alt="" style={{ height: 26 }} />
            <span className="t-title">Nexly</span>
          </span>
          <div className="tabheader-end">
            <LocaleToggle />
            <Link to="/settings/notifications" className="icon-btn muted" aria-label={t("profile", "settingNotifications")}>
              <Icon name="notifications" />
            </Link>
          </div>
        </header>
      )}

      <div className="content content-tight">
        <section className="hero">
          <div className="row-wrap">
            <Chip label={t("discover", "certified")} icon="verified" tone="tertiary" />
            <Chip label={t("discover", "hub")} tone="primary" />
          </div>
          <h1 className="t-display hero-title">{t("discover", "heroTitle")}</h1>
          <p className="t-body hero-lead" style={{ maxWidth: 620 }}>{t("discover", "heroLead")}</p>
          <p className="t-micro hero-meta">{t("discover", "heroMentors")}</p>
        </section>

        <label className="pill-input">
          <Icon name="search" size={20} />
          <span className="sr">{t("discover", "searchPlaceholder")}</span>
          <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("discover", "searchPlaceholder")} />
        </label>

        <Loader query={filters}>
          {(list) => (
            <div className="chips-scroll" role="group" aria-label={t("discover", "listTitle")}>
              {list.map((f) => (
                <Chip key={f.id} label={f.label} selected={filter === f.id} onClick={() => setFilter(f.id)} />
              ))}
            </div>
          )}
        </Loader>

        <section style={{ minHeight: 200 }}>
          <SectionHeader title={t("discover", "listTitle")} trailing={t("discover", "sort")} />
          <Loader query={teachers}>
            {(list) =>
              list.length === 0 ? (
                <Empty icon="search-off">{t("discover", "empty")}</Empty>
              ) : (
                <div className="grid grid-2 grid-3">
                  {list.map((teacher) => (
                    <TeacherCard key={teacher.id} teacher={teacher} />
                  ))}
                </div>
              )
            }
          </Loader>
        </section>
      </div>
    </div>
  );
}
