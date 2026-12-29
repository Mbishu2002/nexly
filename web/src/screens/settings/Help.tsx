import { useState } from "react";
import { LegalLinks } from "../../components/AuthFrame";
import { SettingsPage } from "../../components/SettingsPage";
import { Icon, Section } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import type { ScreenProps } from "../../lib/screen";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "support@nexly.app";
/** The reporting answer, opened when arriving from "Safety". */
const SAFETY_FAQ = 3;

export default function Help({ query }: ScreenProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(query.get("topic") === "safety" ? SAFETY_FAQ : null);
  const answers = t("settings", "faqAnswers");

  return (
    <SettingsPage title={t("settings", "helpTitle")}>
      <div className="content">
        <Section title={t("settings", "faqTitle")}>
          {t("settings", "faqQuestions").map((q, i) => (
            <div key={q}>
              <button type="button" className="list-row entry-row" aria-expanded={open === i} aria-controls={`faq-${i}`} onClick={() => setOpen(open === i ? null : i)}>
                <span className="t-body grow semibold">{q}</span>
                <Icon name={open === i ? "expand-less" : "expand-more"} size={20} color="var(--on-surface-variant)" />
              </button>
              {open === i ? (
                <p id={`faq-${i}`} className="t-body muted faq-answer">
                  {answers[i]}
                </p>
              ) : null}
            </div>
          ))}
        </Section>
        <Section title={t("settings", "contactTitle")}>
          <p className="t-body muted">{t("settings", "contactBody")}</p>
          <a className="btn btn-link" href={`mailto:${SUPPORT_EMAIL}`}>
            {t("settings", "contactCta")}
          </a>
          <LegalLinks />
        </Section>
      </div>
    </SettingsPage>
  );
}
