import { useState } from "react";
import { AppBar, Card, Icon, SectionHeader } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import type { ScreenProps } from "../../lib/screen";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "support@nexly.app";
/** The reporting answer, opened when arriving from "Safety". */
const SAFETY_FAQ = 3;

export default function Help({ query }: ScreenProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(query.get("topic") === "safety" ? SAFETY_FAQ : null);
  const questions = t("settings", "faqQuestions");
  const answers = t("settings", "faqAnswers");

  return (
    <div className="screen screen-narrow">
      <AppBar title={t("settings", "helpTitle")} fallback="/profile" />
      <div className="content">
        <section>
          <SectionHeader title={t("settings", "faqTitle")} />
          <Card className="list">
            {questions.map((q, i) => (
              <div key={q} className="list-row" style={{ flexDirection: "column", alignItems: "stretch", padding: 0 }}>
                <button
                  type="button"
                  className="list-row"
                  aria-expanded={open === i}
                  aria-controls={`faq-${i}`}
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <span className="t-body grow" style={{ fontWeight: 600 }}>{q}</span>
                  <Icon name={open === i ? "expand-less" : "expand-more"} size={20} color="var(--on-surface-variant)" />
                </button>
                {open === i ? (
                  <p id={`faq-${i}`} className="t-body muted" style={{ padding: "0 14px 14px" }}>
                    {answers[i]}
                  </p>
                ) : null}
              </div>
            ))}
          </Card>
        </section>
        <Card className="stack">
          <h2 className="t-subheading">{t("settings", "contactTitle")}</h2>
          <p className="t-caption muted">{t("settings", "contactBody")}</p>
          <div>
            <a className="btn btn-tonal" href={`mailto:${SUPPORT_EMAIL}`}>
              <Icon name="mail-outline" size={18} />
              {t("settings", "contactCta")}
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}

