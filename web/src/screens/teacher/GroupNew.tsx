import { useState } from "react";
import { addDays, zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Button, ErrorNote, Footer, Loader } from "../../components/ui";
import { api, type GroupInput, type Onboarding, type TeacherEdit } from "../../lib/api";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";

const DURATIONS = [45, 60, 90, 120];
/** The server's largest group. */
const SIZES = [2, 3, 4, 5, 6];

export default function GroupNew() {
  const query = useQuery(async (o) => {
    const [me, options, settings] = await Promise.all([api.getTeacherEdit(o), api.getOnboarding(o), api.getSettings(o)]);
    return { me, options, tz: settings.timezone };
  });
  return (
    <div className="screen screen-narrow">
      <AppBar title="" fallback="/schedule" />
      <Loader query={query} skeleton="form" page>
        {(d) => <Form {...d} />}
      </Loader>
    </div>
  );
}

function Form({ me, options, tz }: { me: TeacherEdit; options: Onboarding; tz: string }) {
  const { t, fill, locale } = useI18n();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: tz });
  const [form, setForm] = useState<GroupInput>({
    topic: "",
    description: "",
    language: me.languages[0]?.slug ?? "",
    level: "",
    day: addDays(today, 7),
    time: "16:00",
    duration: 60,
    capacity: 6,
  });
  const set = (patch: Partial<GroupInput>) => setForm((f) => ({ ...f, ...patch }));
  const create = useMutation(api.createGroup);
  const ready = form.topic.trim().length >= 3 && form.language !== "" && form.day !== "" && form.time !== "";

  return (
    <form
      className="grow stack-page"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return;
        const made = await create.run({ ...form, topic: form.topic.trim(), description: form.description.trim() });
        if (made) navigate(`/groups/${made.id}`, { replace: true });
      }}
    >
      <div className="content content-tight">
        <div className="stack-sm">
          <h1 className="t-title">{t("groups", "newTitle")}</h1>
          <p className="t-body muted">{t("groups", "newLead")}</p>
        </div>
        <div className="stack-form">
          <label className="field">
            <span className="label">{t("groups", "topic")}</span>
            <input className="input" maxLength={120} value={form.topic} placeholder={t("groups", "topicPlaceholder")} onChange={(e) => set({ topic: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">{t("groups", "description")}</span>
            <textarea className="textarea" rows={4} maxLength={1000} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <div className="fields-row">
            <label className="field">
              <span className="label">{t("lessons", "languageLabel")}</span>
              <select className="select" value={form.language} onChange={(e) => set({ language: e.target.value })}>
                {me.languages.map((l) => (
                  <option key={l.slug} value={l.slug}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">{t("lessonDetail", "level")}</span>
              <select className="select" value={form.level} onChange={(e) => set({ level: e.target.value })}>
                <option value="">{t("groups", "anyLevel")}</option>
                {options.levels.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.code} · {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">{t("groups", "day")}</span>
              <input className="input num" type="date" min={today} value={form.day} onChange={(e) => set({ day: e.target.value })} />
            </label>
            <label className="field">
              <span className="label">{t("groups", "time")}</span>
              <input className="input num" type="time" step={300} value={form.time} onChange={(e) => set({ time: e.target.value })} />
            </label>
            <label className="field">
              <span className="label">{t("groups", "duration")}</span>
              <select className="select" value={form.duration} onChange={(e) => set({ duration: Number(e.target.value) })}>
                {DURATIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} min
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">{t("groups", "capacity")}</span>
              <select className="select" value={form.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })}>
                {SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="t-label muted">{fill(t("groups", "times"), { tz: zoneLabel(tz) })}</p>
        </div>
      </div>
      <Footer>
        {create.error ? <ErrorNote>{errorText(create.error, locale)}</ErrorNote> : null}
        <Button full type="submit" busy={create.pending} disabled={!ready} label={t("groups", "createCta")} />
      </Footer>
    </form>
  );
}
