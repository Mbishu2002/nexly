/* "Continue with Google" on the web, through Google Identity Services.
 *
 * Google draws the button itself (its branding rules), and on success hands
 * back an ID token: the same token the app sends, verified by the backend's
 * POST /v1/auth/google. Needs VITE_GOOGLE_CLIENT_ID (a "Web application"
 * OAuth client whose authorised JavaScript origins include this site), and
 * that id in the backend's GOOGLE_CLIENT_ID list. */

import { useEffect, useRef, useState } from "react";

export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

type CredentialResponse = { credential?: string };
type Gis = {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (r: CredentialResponse) => void; ux_mode?: "popup" }): void;
      renderButton(
        el: HTMLElement,
        options: {
          type?: "standard";
          theme?: "outline" | "filled_blue";
          size?: "large";
          shape?: "pill";
          text?: "continue_with" | "signup_with" | "signin_with";
          logo_alignment?: "left" | "center";
          width?: number;
          locale?: string;
        },
      ): void;
    };
  };
};

declare global {
  interface Window {
    google?: Gis;
  }
}

let loading: Promise<Gis> | null = null;

/** Loads Google's script once per page. */
function loadGis(): Promise<Gis> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  loading ??= new Promise<Gis>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google) : reject(new Error("Google script loaded without its API")));
    script.onerror = () => {
      loading = null;
      reject(new Error("Google script failed to load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function GoogleButton({
  signUp,
  locale,
  disabled,
  onCredential,
  onError,
}: {
  signUp: boolean;
  locale: string;
  disabled?: boolean;
  onCredential: (idToken: string) => void;
  onError: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // The latest handlers, so the one-time initialize() never calls stale ones.
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };

  useEffect(() => {
    let cancelled = false;
    loadGis()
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
  }, [signUp, locale]);

  if (failed) return null;
  return (
    <div
      ref={box}
      className="google-btn"
      aria-disabled={disabled || undefined}
      style={disabled ? { pointerEvents: "none", opacity: 0.6 } : undefined}
    />
  );
}
