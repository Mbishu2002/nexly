import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { GoogleLogo } from "@/components/GoogleLogo";
import { Button, Icon, Txt, withFont } from "@/components/ui";
import { LocaleToggle } from "@/components/Screen";
import Logo from "@/components/Logo";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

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
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 409
          ? t("auth", "emailTaken")
          : status === 422
            ? t("auth", "passwordHint")
            : status === 401 || status === 403
              ? t("auth", "invalid")
              : t("auth", "failed"),
      );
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
    !busy &&
    (signingUp ? name.trim().length > 0 && password.length >= 8 : password.length > 0);

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.top}>
          <LocaleToggle />
        </View>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.brand}>
            <Logo />
            <Txt variant="display" style={{ textAlign: "center" }}>
              {signingUp ? t("auth", "signUpTitle") : t("auth", "title")}
            </Txt>
            <Txt variant="body" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
              {signingUp ? t("auth", "signUpLead") : t("auth", "lead")}
            </Txt>
          </View>

          <View style={{ gap: spacing.md }}>
            {signingUp ? (
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t("auth", "name")}
                placeholderTextColor={colors.outline}
                autoComplete="name"
                textContentType="name"
                maxLength={160}
                style={withFont(s.input)}
              />
            ) : null}
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={t("auth", "email")}
              placeholderTextColor={colors.outline}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              style={withFont(s.input)}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={signingUp ? `${t("auth", "password")} (${t("auth", "passwordHint")})` : t("auth", "password")}
              placeholderTextColor={colors.outline}
              secureTextEntry
              autoComplete={signingUp ? "new-password" : "password"}
              textContentType={signingUp ? "newPassword" : "password"}
              onSubmitEditing={() => canSubmit && submit()}
              style={withFont(s.input)}
            />
            {error ? (
              <View style={s.error}>
                <Icon name="error-outline" size={16} color={colors.onErrorContainer} />
                <Txt variant="label" color={colors.onErrorContainer} style={{ flex: 1 }}>
                  {error}
                </Txt>
              </View>
            ) : null}
            <Button
              full
              label={signingUp ? t("auth", "signUpSubmit") : t("auth", "submit")}
              onPress={submit}
              disabled={!canSubmit}
            />
            {busy ? <ActivityIndicator color={colors.primary} /> : null}
          </View>

          {googleConfigured || appleAvailable ? (
            <>
              <View style={s.orRow}>
                <View style={s.rule} />
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {t("auth", "or")}
                </Txt>
                <View style={s.rule} />
              </View>
              <View style={{ gap: spacing.md }}>
                {googleConfigured ? (
                  <GoogleButton
                    label={signingUp ? t("auth", "googleSignUp") : t("auth", "google")}
                    disabled={busy}
                    onToken={(idToken) => run(() => api.signInWithGoogle({ idToken }, { locale }))}
                    onError={() => setError(t("auth", "failed"))}
                  />
                ) : null}
                {appleAvailable ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={radius.pill}
                    style={{ height: 48 }}
                    onPress={apple}
                  />
                ) : null}
              </View>
            </>
          ) : null}

          <View style={s.switchRow}>
            <Txt variant="caption" color={colors.onSurfaceVariant}>
              {signingUp ? t("auth", "haveAccount") : t("auth", "noAccount")}
            </Txt>
            <Pressable
              hitSlop={8}
              onPress={() => {
                setMode(signingUp ? "signIn" : "signUp");
                setError(null);
              }}
            >
              <Txt variant="label" color={colors.primary} style={{ fontWeight: "700" }}>
                {signingUp ? t("auth", "signInLink") : t("auth", "createAccount")}
              </Txt>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  root: { flex: 1, backgroundColor: colors.surface },
  top: { alignItems: "flex-end", paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  scroll: { padding: spacing.xl, gap: layout.section, flexGrow: 1, justifyContent: "center" },
  brand: { alignItems: "center", gap: spacing.md },
  input: {
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.onSurface,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  orRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rule: { flex: 1, height: 1, backgroundColor: colors.outlineVariant },
  google: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLowest,
  },
  switchRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm },
});
