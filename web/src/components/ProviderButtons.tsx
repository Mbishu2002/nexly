import { useEffect, useRef, useState } from "react";
import { APPLE_MARK, GOOGLE_MARK } from "@shared/brands";
import { useI18n } from "../lib/i18n";
import { APPLE_CLIENT_ID, appleSignIn, GOOGLE_CLIENT_ID, loadApple, loadGoogle } from "../lib/oauth";

type Props = {
  signUp: boolean;
  disabled: boolean;
  onGoogle: (idToken: string) => void;
  onApple: (idToken: string, name?: string) => void;
  onError: (message: string) => void;
};

/** Continue with Google or Apple. Either one signs in, or creates the account
 *  on first use. Without its client id a button says so instead of vanishing. */
export function ProviderButtons({ signUp, disabled, onGoogle, onApple, onError }: Props) {
  const { t, fill } = useI18n();
  const off = (provider: string) => onError(fill(t("auth", "providerOff"), { provider }));

  // Loaded ahead: a browser only opens Apple's window straight from the click.
  useEffect(() => {
    if (APPLE_CLIENT_ID) loadApple().catch(() => {});
  }, []);

  const apple = async () => {
    if (!APPLE_CLIENT_ID) return off("Apple");
    try {
      const r = await appleSignIn();
      if (r) onApple(r.idToken, r.name);
    } catch {
      onError(t("auth", "failed"));
    }
  };

  return (
    <div className="providers">
      {GOOGLE_CLIENT_ID ? (
        <GoogleButton signUp={signUp} disabled={disabled} onCredential={onGoogle} onError={() => onError(t("auth", "failed"))} />
      ) : (
        <GoogleFace label={t("auth", signUp ? "googleSignUp" : "google")} disabled={disabled} onClick={() => off("Google")} />
      )}
      <button type="button" className="provider provider-apple" disabled={disabled} onClick={() => void apple()}>
        <svg viewBox={APPLE_MARK.viewBox} aria-hidden="true">
          <path fill="currentColor" d={APPLE_MARK.path} />
        </svg>
        {t("auth", "apple")}
      </button>
    </div>
  );
}

function GoogleFace({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className="provider" disabled={disabled} onClick={onClick}>
      <svg viewBox={GOOGLE_MARK.viewBox} aria-hidden="true">
        {GOOGLE_MARK.paths.map(([fill, d]) => (
          <path key={fill} fill={fill} d={d} />
        ))}
      </svg>
      {label}
    </button>
  );
}

/** Google draws this one itself: its rules, and the only way to an ID token. */
function GoogleButton({ signUp, disabled, onCredential, onError }: { signUp: boolean; disabled: boolean; onCredential: (idToken: string) => void; onError: () => void }) {
  const { t, locale } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // The latest handlers, so the one-time initialize() never calls stale ones.
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };

  useEffect(() => {
    let cancelled = false;
    loadGoogle()
      .then((gis) => {
        if (cancelled || !box.current) return;
        gis.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: "popup",
          callback: (r) => (r.credential ? handlers.current.onCredential(r.credential) : handlers.current.onError()),
        });
        box.current.replaceChildren();
        gis.accounts.id.renderButton(box.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: signUp ? "signup_with" : "continue_with",
          logo_alignment: "center",
          // Google caps the width at 400px; match the form.
          width: Math.min(400, Math.round(box.current.getBoundingClientRect().width) || 400),
          locale,
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [signUp, locale, failed]);

  // Blocked or offline: the same button, which tries again when pressed.
  if (failed) {
    return (
      <GoogleFace
        label={t("auth", signUp ? "googleSignUp" : "google")}
        disabled={disabled}
        onClick={() => {
          setFailed(false);
          onError();
        }}
      />
    );
  }
  return <div ref={box} className="google-btn" aria-disabled={disabled || undefined} style={disabled ? { pointerEvents: "none", opacity: 0.6 } : undefined} />;
}
