import { useEffect, useState } from "react";
import { View } from "react-native";
import { LegalLinks } from "@/components/LegalLinks";
import { PhotoField } from "@/components/PhotoField";
import { Body, Loader } from "@/components/Screen";
import { SettingsPage } from "@/components/SettingsPage";
import { Button, Callout, ConfirmDialog, ErrorNote, Field, Section, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import type { AccountSettings } from "@/lib/api/types";

/* Photo, name, password, signing out and deleting the account. */
export default function Account() {
  const { t, locale } = useI18n();
  const { signOut } = useAuth();
  const query = useQuery((o) => api.getSettings(o));
  const [asking, setAsking] = useState(false);
  const remove = useMutation(async () => {
    await api.deleteAccount();
    return true;
  });

  return (
    <SettingsPage title={t("settings", "accountTitle")}>
      <Loader query={query} skeleton="form" page>
        {(account) => (
          <Body>
            <View style={{ gap: spacing.xl }}>
              <PhotoField name={account.name} uri={account.avatar} onChange={query.refetch} />
              <Name account={account} onSaved={query.refetch} />
              <View>
                <Txt variant="label" muted>
                  {t("settings", "email")}
                </Txt>
                <Txt>{account.email}</Txt>
              </View>
            </View>
            <Section title={t("settings", "passwordTitle")}>{account.hasPassword ? <Password /> : <PasswordByEmail email={account.email} />}</Section>
            <View>
              {/* The guard takes a signed-out person to the sign-in screen. */}
              <Button variant="text" label={t("settings", "signOut")} onPress={signOut} />
              <Button variant="text" tone="danger" label={t("settings", "deleteCta")} onPress={() => setAsking(true)} />
              <LegalLinks />
            </View>
            <ConfirmDialog
              open={asking}
              title={t("settings", "deleteConfirmTitle")}
              body={`${t("settings", "deleteBody")} ${t("settings", "deleteConfirmBody")}`}
              confirm={t("settings", "deleteCta")}
              keep={t("common", "cancel")}
              busy={remove.pending}
              error={remove.error ? errorText(remove.error, locale) : null}
              onClose={() => setAsking(false)}
              onConfirm={async () => {
                if (!(await remove.run(undefined))) return;
                setAsking(false);
                await signOut();
              }}
            />
          </Body>
        )}
      </Loader>
    </SettingsPage>
  );
}

function Name({ account, onSaved }: { account: AccountSettings; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(account.name);
  const save = useMutation(api.updateSettings);
  useEffect(() => setName(account.name), [account.name]);
  const changed = name.trim() !== "" && name.trim() !== account.name;
  return (
    <View style={{ gap: spacing.md }}>
      <Field label={t("settings", "name")} value={name} maxLength={120} autoComplete="name" onChangeText={setName} />
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      {changed ? (
        <Button
          busy={save.pending}
          label={t("settings", "save")}
          onPress={async () => {
            if (await save.run({ name: name.trim() })) onSaved();
          }}
        />
      ) : null}
    </View>
  );
}

function Password() {
  const { t, locale } = useI18n();
  const { signIn } = useAuth();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const change = useMutation((input: { current: string; password: string }) => api.changePassword(input));
  const submit = async () => {
    setDone(false);
    const session = await change.run({ current, password });
    if (!session) return;
    // Older sessions stop working, this one included: take the new one.
    await signIn(session.access_token);
    setCurrent("");
    setPassword("");
    setDone(true);
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <Field label={t("settings", "currentPassword")} secureTextEntry value={current} autoComplete="current-password" onChangeText={setCurrent} />
      <Field label={t("auth", "newPassword")} hint={t("auth", "passwordHint")} secureTextEntry value={password} autoComplete="new-password" onChangeText={setPassword} />
      {change.error ? <ErrorNote>{errorText(change.error, locale)}</ErrorNote> : null}
      {done ? (
        <Callout icon="check-circle" tone="good">
          {t("settings", "passwordChanged")}
        </Callout>
      ) : null}
      {current || password ? <Button busy={change.pending} disabled={!current || password.length < 8} label={t("settings", "changePassword")} onPress={submit} /> : null}
    </View>
  );
}

/** Google and Apple accounts prove who they are through their inbox. */
function PasswordByEmail({ email }: { email: string }) {
  const { t, locale } = useI18n();
  const [sent, setSent] = useState(false);
  const send = useMutation(async () => {
    await api.forgotPassword({ email });
    return true;
  });
  return (
    <View style={{ gap: spacing.sm }}>
      <Txt muted>{t("settings", "noPassword")}</Txt>
      {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
      {sent ? (
        <Txt variant="label">{t("settings", "linkSent")}</Txt>
      ) : (
        <Button variant="text" busy={send.pending} label={t("settings", "askLink")} onPress={async () => setSent(Boolean(await send.run(undefined)))} />
      )}
    </View>
  );
}
