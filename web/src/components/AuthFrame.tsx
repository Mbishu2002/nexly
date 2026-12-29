import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { LocaleToggle } from "./ui";

/** The page around signing in: the brand on one side, the form on the other. */
export function AuthFrame({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  const w = useWebT();
  return (
    <div className="auth">
      <aside className="auth-art" aria-hidden="true">
        <img src="/mark.png" alt="" width={72} />
        <p className="t-display">{w("authArtTitle")}</p>
        <p className="t-body c-primary-fixed">{w("authArtLead")}</p>
      </aside>
      <div className="auth-panel">
        <div className="row justify-end">
          <LocaleToggle />
        </div>
        <div className="auth-form">
          <div className="stack-sm">
            <h1 className="t-display">{title}</h1>
            <p className="t-body muted">{lead}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

const SITE = (import.meta.env.VITE_LANDING_URL || "https://nexly.app").replace(/\/$/, "");

/** Terms and privacy, on the public site, in the reader's language. */
export function LegalLinks() {
  const { t, locale } = useI18n();
  const [terms, privacy] = locale === "fr" ? ["conditions", "confidentialite"] : ["en/terms", "en/privacy"];
  return (
    <p className="row gap-lg t-label">
      <a href={`${SITE}/${terms}`}>{t("common", "terms")}</a>
      <a href={`${SITE}/${privacy}`}>{t("common", "privacy")}</a>
    </p>
  );
}
