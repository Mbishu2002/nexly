import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { LocaleToggle } from "./ui";

/* How you say hello in the languages people come here to learn. */
const HELLO = [
  ["Mbolo", "Ewondo"],
  ["Idibá", "Douala"],
  ["On dit quoi ?", "Camfranglais"],
  ["Bonjour", "Français"],
  ["Hello", "English"],
  ["Guten Tag", "Deutsch"],
] as const;

/** The page around signing in: the form, beside a greeting on large screens. */
export function AuthFrame({ title, lead, children }: { title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="auth">
      <header className="auth-top">
        <Link to="/sign-in" className="brand" aria-label="Nexly">
          <img src="/mark.png" alt="" />
          <span className="wordmark" aria-hidden="true">
            <b>N</b>exly
          </span>
        </Link>
        <LocaleToggle />
      </header>
      <aside className="auth-hello" aria-hidden="true">
        {HELLO.map(([word, language]) => (
          <p key={language}>
            <span>{word}</span>
            <small>{language}</small>
          </p>
        ))}
      </aside>
      <main className="auth-form">
        <div className="stack-sm">
          <h1 className="t-display">{title}</h1>
          {lead ? <div className="t-body muted">{lead}</div> : null}
        </div>
        {children}
      </main>
    </div>
  );
}

const SITE = (import.meta.env.VITE_LANDING_URL || "https://nexly.app").replace(/\/$/, "");

function useLegal() {
  const { locale } = useI18n();
  const [terms, privacy] = locale === "fr" ? ["conditions", "confidentialite"] : ["en/terms", "en/privacy"];
  return { terms: `${SITE}/${terms}`, privacy: `${SITE}/${privacy}` };
}

/** Terms and privacy, on the public site, in the reader's language. */
export function LegalLinks() {
  const { t } = useI18n();
  const to = useLegal();
  return (
    <p className="row gap-lg t-label">
      <a href={to.terms}>{t("common", "terms")}</a>
      <a href={to.privacy}>{t("common", "privacy")}</a>
    </p>
  );
}

/** What carrying on means, as one sentence with its two links inside. */
export function LegalLine() {
  const { t } = useI18n();
  const to = useLegal();
  return (
    <p className="t-label muted">
      {t("auth", "agree")
        .split(/(\{terms\}|\{privacy\})/)
        .map((part) =>
          part === "{terms}" ? (
            <a key={part} href={to.terms}>
              {t("auth", "agreeTerms")}
            </a>
          ) : part === "{privacy}" ? (
            <a key={part} href={to.privacy}>
              {t("auth", "agreePrivacy")}
            </a>
          ) : (
            part
          ),
        )}
    </p>
  );
}
