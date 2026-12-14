import { useEffect, useRef, useState } from "react";
import { AppBar, Button, Card, Icon, Loader, type IconName } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";

/* Name, sign-in method, sign-out and account deletion. */
export default function Account() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const query = useQuery((o) => api.getSettings(o));
  const save = useMutation(api.updateSettings);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (query.data) setName(query.data.name);
  }, [query.data]);

  const leave = async () => {
    await signOut();
    navigate("/sign-in", { replace: true });
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError(false);
    try {
      await api.deleteAccount();
      dialog.current?.close();
      await leave();
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="screen screen-form">
      <AppBar title={t("settings", "accountTitle")} fallback="/profile" />
      <Loader query={query}>
        {(acct) => (
          <div className="content">
            <form
              className="field"
              onSubmit={async (e) => {
                e.preventDefault();
                setSaved(false);
                if (await save.run({ name: name.trim() })) setSaved(true);
              }}
            >
              <label className="label" htmlFor="acct-name">{t("settings", "name")}</label>
              <input
                id="acct-name"
                className="input"
                value={name}
                maxLength={120}
                autoComplete="name"
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
              {save.error ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
              <div>
                <Button
                  type="submit"
                  busy={save.pending}
                  icon={saved ? "check" : undefined}
                  label={saved ? t("settings", "saved") : t("settings", "save")}
                  disabled={!name.trim() || name.trim() === acct.name}
                />
              </div>
            </form>

            <Card className="list">
              <Row icon="mail-outline" label={t("settings", "email")} value={acct.email} />
              <Row icon="key" label={t("settings", "signInMethod")} value={acct.oauth ? t("settings", "methodOAuth") : t("settings", "methodPassword")} />
            </Card>

            <Button full variant="outlined" icon="logout" label={t("settings", "signOut")} onClick={leave} />

            <Card className="stack">
              <h2 className="t-subheading" style={{ color: "var(--error)" }}>{t("settings", "deleteTitle")}</h2>
              <p className="t-caption muted">{t("settings", "deleteBody")}</p>
              <div>
                <Button variant="danger" icon="delete-forever" label={t("settings", "deleteCta")} onClick={() => dialog.current?.showModal()} />
              </div>
            </Card>

            <dialog ref={dialog} className="dialog" aria-labelledby="del-title">
              <h2 id="del-title" className="t-heading">{t("settings", "deleteConfirmTitle")}</h2>
              <p className="t-body muted">{t("settings", "deleteConfirmBody")}</p>
              {deleteError ? <p className="error-text" role="alert" style={{ marginTop: 8 }}>{t("settings", "saveError")}</p> : null}
              <div className="btn-row">
                <Button variant="outlined" label={t("common", "cancel")} onClick={() => dialog.current?.close()} />
                <Button variant="danger" busy={deleting} label={t("settings", "deleteCta")} onClick={remove} />
              </div>
            </dialog>
          </div>
        )}
      </Loader>
    </div>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="list-row">
      <Icon name={icon} size={20} color="var(--on-surface-variant)" />
      <span className="grow">
        <span className="t-micro muted" style={{ display: "block" }}>{label}</span>
        <span className="t-body">{value}</span>
      </span>
    </div>
  );
}
