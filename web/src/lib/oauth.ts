/* Google and Apple sign-in for the browser. Both hand back an ID token, the
 * same one the app sends, which the backend verifies.
 *
 * VITE_GOOGLE_CLIENT_ID: a "Web application" OAuth client whose authorised
 *   JavaScript origins include this site.
 * VITE_APPLE_CLIENT_ID: an Apple "Services ID" whose return URLs include
 *   https://<this site>/sign-in.
 * Each id must also be in the backend's GOOGLE_CLIENT_ID / APPLE_CLIENT_ID. */

export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
export const APPLE_CLIENT_ID: string = import.meta.env.VITE_APPLE_CLIENT_ID ?? "";

type Gis = {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: "popup" }): void;
      renderButton(
        el: HTMLElement,
        options: {
          type?: "standard";
          theme?: "outline";
          size?: "large";
          shape?: "pill";
          text?: "continue_with" | "signup_with";
          logo_alignment?: "center";
          width?: number;
          locale?: string;
        },
      ): void;
    };
  };
};
type AppleId = {
  auth: {
    init(options: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }): void;
    signIn(): Promise<{
      authorization: { id_token?: string };
      // Only on the very first sign-in.
      user?: { name?: { firstName?: string; lastName?: string } };
    }>;
  };
};

declare global {
  interface Window {
    google?: Gis;
    AppleID?: AppleId;
  }
}

const pending = new Map<string, Promise<void>>();

/** Adds a script once; a failed one can be asked for again. */
function script(src: string): Promise<void> {
  let p = pending.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        pending.delete(src);
        el.remove();
        reject(new Error(`Could not load ${src}`));
      };
      document.head.appendChild(el);
    });
    pending.set(src, p);
  }
  return p;
}

export async function loadGoogle(): Promise<Gis> {
  await script("https://accounts.google.com/gsi/client");
  if (!window.google?.accounts?.id) throw new Error("Google's script loaded without its API");
  return window.google;
}

export async function loadApple(): Promise<AppleId> {
  await script("https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js");
  if (!window.AppleID) throw new Error("Apple's script loaded without its API");
  window.AppleID.auth.init({ clientId: APPLE_CLIENT_ID, scope: "name email", redirectURI: `${location.origin}/sign-in`, usePopup: true });
  return window.AppleID;
}

/** Opens Apple's window. Null when the person closed it. */
export async function appleSignIn(): Promise<{ idToken: string; name?: string } | null> {
  const apple = await loadApple();
  try {
    const r = await apple.auth.signIn();
    if (!r.authorization.id_token) throw new Error("No identity token");
    const name = [r.user?.name?.firstName, r.user?.name?.lastName].filter(Boolean).join(" ");
    return { idToken: r.authorization.id_token, name: name || undefined };
  } catch (e) {
    const code = (e as { error?: string }).error;
    if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") return null;
    throw e;
  }
}
