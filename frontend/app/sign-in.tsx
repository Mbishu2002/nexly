import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { AuthFrame } from "@/components/AuthFrame";
import { GoogleLogo } from "@/components/GoogleLogo";
import { LegalLinks } from "@/components/LegalLinks";
import { Button, ErrorNote, Field, Txt } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { border, colors, layout, radius, spacing } from "@/lib/theme";

// Completes the Google redirect when the app is reopened by the browser.
WebBrowser.maybeCompleteAuthSession();

const GOOGLE = {
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined,
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined,
};
const googleConfigured = Boolean(
  Platform.select({ ios: GOOGLE.iosClientId, android: GOOGLE.androidClientId, default: GOOGLE.webClientId }),
);

/* Sign in, or create an account with email and password. Google and Apple
 * create the account on first use, so they serve both modes. */
export default function SignIn() {
  const { t, locale } = useI18n();
  const { signIn } = useAuth();

  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const signingUp = mode === "signUp";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  const run = async (call: () => Promise<{ access_token: string }>) => {
    setBusy(true);
    setError(null);
    try {
      const token = await call();
      await signIn(token.access_token);
    } catch (e) {
      // A refused sign-in is a 401, which elsewhere means an old session.
      const refused = e instanceof ApiError && (e.status === 401 || e.status === 403);
      setError(refused ? t("auth", "invalid") : errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(() =>
      signingUp
        ? api.register({ name: name.trim(), email: email.trim(), password }, { locale })
        : api.login({ email: email.trim(), password }, { locale }),
    );

  const apple = async () => {
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) throw new Error("No identity token");
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(" ");
      await run(() =>
        api.signInWithApple({ idToken: cred.identityToken!, name: name || undefined }, { locale }),
      );
    } catch (e) {
      if ((e as { code?: string }).code !== "ERR_REQUEST_CANCELED") setError(t("auth", "failed"));
    }
  };

  const canSubmit =
    email.includes("@") &&
    (signingUp ? name.trim().length > 0 && password.length >= 8 : password.length > 0);

  return (
    <AuthFrame title={t("auth", signingUp ? "signUpTitle" : "title")} lead={t("auth", signingUp ? "signUpLead" : "lead")}>
      <View style={{ gap: spacing.lg }}>
        {signingUp ? <Field label={t("auth", "name")} value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={120} /> : null}
        <Field label={t("auth", "email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field
          label={t("auth", "password")}
          hint={signingUp ? t("auth", "passwordHint") : undefined}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={signingUp ? "new-password" : "password"}
          textContentType={signingUp ? "newPassword" : "password"}
          onSubmitEditing={() => canSubmit && !busy && submit()}
        />
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Button full busy={busy} disabled={!canSubmit} label={t("auth", signingUp ? "signUpSubmit" : "submit")} onPress={submit} />
        {signingUp ? null : <Button variant="text" label={t("auth", "forgot")} to="/forgot-password" />}
      </View>

      {googleConfigured || appleAvailable ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="label" muted center>
            {t("auth", "or")}
          </Txt>
          {googleConfigured ? (
            <GoogleButton
              label={t("auth", signingUp ? "googleSignUp" : "google")}
              disabled={busy}
              onToken={(idToken) => run(() => api.signInWithGoogle({ idToken }, { locale }))}
              onError={() => setError(t("auth", "failed"))}
            />
          ) : null}
          {appleAvailable ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={layout.controlHeight / 2}
              style={{ height: layout.controlHeight }}
              onPress={apple}
            />
          ) : null}
        </View>
      ) : null}

      <View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <Txt variant="label" muted>
            {t("auth", signingUp ? "haveAccount" : "noAccount")}
          </Txt>
          <Button
            variant="text"
            label={t("auth", signingUp ? "signInLink" : "createAccount")}
            onPress={() => {
              setMode(signingUp ? "signIn" : "signUp");
              setError(null);
            }}
          />
        </View>
        {signingUp ? (
          <Txt variant="label" muted>
            {t("auth", "agree")}
          </Txt>
        ) : null}
        <LegalLinks />
      </View>
    </AuthFrame>
  );
}

/** Its own component: the Google hook must only mount when client IDs exist,
 *  since it throws on the current platform without one. */
function GoogleButton({
  label,
  disabled,
  onToken,
  onError,
}: {
  label: string;
  disabled: boolean;
  onToken: (idToken: string) => void;
  onError: () => void;
}) {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest(GOOGLE);

  useEffect(() => {
    if (response?.type === "success") {
      const idToken = response.params.id_token;
      if (idToken) onToken(idToken);
      else onError();
    } else if (response?.type === "error") {
      onError();
    }
    // Only react to a new response.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return (
    <Pressable
      disabled={disabled || !request}
      onPress={() => promptAsync()}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.google, pressed && { opacity: 0.8 }, (disabled || !request) && { opacity: 0.5 }]}
    >
      <GoogleLogo size={18} />
      <Txt variant="subheading">{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  google: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    height: layout.controlHeight,
    borderRadius: radius.pill,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
  },
});
