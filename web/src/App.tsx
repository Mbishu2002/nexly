import { useEffect } from "react";
import { useAccount } from "./account";
import { useI18n } from "./i18n";
import { Auth } from "./pages/Auth";
import { Checkout } from "./pages/Checkout";
import { Packages } from "./pages/Packages";
import { Return } from "./pages/Return";
import { Link, navigate, useLocation } from "./router";

// The marketing site (landing/), for help and privacy.
const SITE = import.meta.env.VITE_SITE_URL ?? "https://nexly.app";
const SITE_PATHS = {
  help: { fr: "/aide/", en: "/en/help/" },
  privacy: { fr: "/confidentialite/", en: "/en/privacy/" },
};

export function App() {
  const { t, locale, toggle } = useI18n();
  const { me, loading, signOut } = useAccount();
  const { path, query } = useLocation();

  const checkout = path.match(/^\/checkout\/([a-z0-9-]+)\/?$/i);
  const isReturn = path === "/checkout/return" || path === "/checkout/return/";
  const needsAccount = (checkout && !isReturn) || isReturn;

  // Paying needs an account; send the visitor to sign in and back.
  useEffect(() => {
    if (needsAccount && !loading && !me) {
      navigate(`/sign-in?next=${encodeURIComponent(path + location.search)}`, { replace: true });
    }
  }, [needsAccount, loading, me, path]);

  let page: React.ReactNode;
  if (isReturn) page = me ? <Return paymentId={query.get("payment")} /> : null;
  else if (checkout) page = me ? <Checkout packageId={checkout[1]} /> : null;
  else if (path === "/sign-in" || path === "/sign-in/") page = <Auth next={query.get("next") ?? "/"} />;
  else page = <Packages />;

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Link to="/" className="logo">
            <img src="/mark.png" alt="" width={28} height={28} />
            <span>{t("brand")}</span>
          </Link>
          <nav className="top-nav">
            {me ? (
              <>
                <span className="muted who">
                  {me.name} · {me.passCredits} {t("balance")}
                </span>
                <button className="link" onClick={signOut}>
                  {t("signOut")}
                </button>
              </>
            ) : !loading && path !== "/sign-in" ? (
              <Link to={`/sign-in?next=${encodeURIComponent(path)}`} className="link">
                {t("signIn")}
              </Link>
            ) : null}
            <button className="link" onClick={toggle} lang={locale === "fr" ? "en" : "fr"}>
              {t("switchTo")}
            </button>
          </nav>
        </div>
      </header>

      <main id="main">{page}</main>

      <footer className="foot">
        <div className="wrap foot-inner">
          <span>© Nexly</span>
          <a href={`${SITE}${SITE_PATHS.help[locale]}`}>{t("help")}</a>
          <a href={`${SITE}${SITE_PATHS.privacy[locale]}`}>{t("privacy")}</a>
        </div>
      </footer>
    </>
  );
}
