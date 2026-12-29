import { useEffect, useState } from "react";
import { errorText } from "@shared/errors";
import { LegalLinks } from "../../components/AuthFrame";
import { PhotoField } from "../../components/PhotoField";
import { SettingsPage } from "../../components/SettingsPage";
import { Button, Callout, ConfirmDialog, ErrorNote, Loader, Section } from "../../components/ui";
import { api, type AccountSettings } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { rememberSpace } from "../../lib/home";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";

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

  const leave = async () => {
    await signOut();
    rememberSpace(null);
    navigate("/sign-in", { replace: true });
  };

  return (
    <SettingsPage title={t("settings", "accountTitle")}>
      <Loader query={query} skeleton="form" page>
        {(account) => (
          <div className="content">
            <div className="stack-lg">
              <PhotoField name={account.name} uri={account.avatar} onChange={query.refetch} />
              <Name account={account} onSaved={query.refetch} />
              <div className="stack-sm">
                <span className="t-label muted">{t("settings", "email")}</span>
                <span className="t-body">{account.email}</span>
              </div>
            </div>
            <Section title={t("settings", "passwordTitle")}>
              {account.hasPassword ? <Password /> : <PasswordByEmail email={account.email} />}
            </Section>
            <div className="stack items-start">
              <Button variant="link" label={t("settings", "signOut")} onClick={leave} />
              <Button variant="link" className="danger" label={t("settings", "deleteCta")} onClick={() => setAsking(true)} />
              <LegalLinks />
            </div>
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
                if (await remove.run(undefined)) await leave();
              }}
            />
          </div>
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
    <form
      className="stack-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (changed && (await save.run({ name: name.trim() }))) onSaved();
      }}
    >
      <label className="field">
        <span className="label">{t("settings", "name")}</span>
        <input className="input" value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} />
      </label>
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      {changed ? <Button type="submit" className="self-start" busy={save.pending} label={t("settings", "save")} /> : null}
    </form>
  );
}

function Password() {
  const { t, locale } = useI18n();
  const { signIn } = useAuth();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const change = useMutation((input: { current: string; password: string }) => api.changePassword(input));
  return (
    <form
      className="stack-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(false);
        const session = await change.run({ current, password });
        if (!session) return;
        // Older sessions stop working, this one included: take the new one.
        await signIn(session.access_token);
        setCurrent("");
        setPassword("");
        setDone(true);
      }}
    >
      <label className="field">
        <span className="label">{t("settings", "currentPassword")}</span>
        <input className="input" type="password" value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span className="label">{t("auth", "newPassword")}</span>
        <input className="input" type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        <span className="hint">{t("auth", "passwordHint")}</span>
      </label>
      {change.error ? <ErrorNote>{errorText(change.error, locale)}</ErrorNote> : null}
      {done ? (
        <Callout icon="check-circle" tone="good">
          {t("settings", "passwordChanged")}
        </Callout>
      ) : null}
      {current || password ? (
        <Button type="submit" className="self-start" busy={change.pending} disabled={!current || password.length < 8} label={t("settings", "changePassword")} />
      ) : null}
    </form>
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
    <div className="stack items-start">
      <p className="t-body muted">{t("settings", "noPassword")}</p>
      {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
      {sent ? (
        <p className="t-label" role="status">
          {t("settings", "linkSent")}
        </p>
      ) : (
        <Button variant="link" busy={send.pending} label={t("settings", "askLink")} onClick={async () => setSent(Boolean(await send.run(undefined)))} />
      )}
    </div>
  );
}
