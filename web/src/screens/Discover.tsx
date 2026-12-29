import { useEffect, useState } from "react";
import { Bell } from "../components/Bell";
import { TeacherCard } from "../components/TeacherCard";
import { Chip, Empty, Icon, Loader, LocaleToggle } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

export default function Discover({ query }: ScreenProps) {
  const { t } = useI18n();
  const wide = useWide();
  const [filter, setFilter] = useState(query.get("filter") ?? "all");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  // Search is server-side; wait for a pause in typing before asking.
  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(id);
  }, [input]);

  // Filter ids are stable across locales, so switching language keeps results.
  const filters = useQuery((o) => api.listDiscoveryFilters(o));
  const teachers = useQuery((o) => api.listTeachers({ ...o, query: search, filter }), [search, filter], { keep: true });

  return (
    <div className="screen">
      {wide ? null : (
        <header className="tabheader">
          <span className="brand c-on-surface">
            <img src="/mark.png" alt="" className="brand-mark" />
            <span className="t-title">Nexly</span>
          </span>
          <div className="tabheader-end">
            <LocaleToggle />
            <Bell />
          </div>
        </header>
      )}

      <div className="content content-tight">
        <div className="stack-sm">
          <h1 className="t-display">{t("discover", "heroTitle")}</h1>
          <p className="t-body muted">{t("discover", "heroLead")}</p>
        </div>

        <label className="pill-input">
          <Icon name="search" size={20} />
          <span className="sr">{t("discover", "searchPlaceholder")}</span>
          <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("discover", "searchPlaceholder")} />
        </label>

        <Loader query={filters} skeleton="chips">
          {(list) => (
            <div className="chips-scroll" role="group" aria-label={t("discover", "listTitle")}>
              {list.map((f) => (
                <Chip key={f.id} label={f.label} selected={filter === f.id} onClick={() => setFilter(f.id)} />
              ))}
            </div>
          )}
        </Loader>

        <section className="min-h-list">
          <h2 className="sr">{t("discover", "listTitle")}</h2>
          <Loader query={teachers}>
            {(list) =>
              list.length === 0 ? (
                <Empty icon="search-off">{t("discover", "empty")}</Empty>
              ) : (
                <div className="teacher-list">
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
