import { useState } from "react";
import { longDate } from "@shared/dates";
import { errorText } from "@shared/errors";
import { SettingsPage } from "../../components/SettingsPage";
import { Avatar, Button, Empty, ErrorNote, Loader, Row } from "../../components/ui";
import { api } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

export default function Blocked() {
  const { t, fill, locale } = useI18n();
  const query = useQuery(() => api.listBlocked());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const unblock = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await api.unblock(id);
      query.refetch();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SettingsPage title={t("blocked", "title")}>
      <Loader query={query} page>
        {(list) => (
          <div className="content content-tight">
            <p className="t-body muted">{t("blocked", "lead")}</p>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            {list.length === 0 ? (
              <Empty icon="person-off">{t("blocked", "empty")}</Empty>
            ) : (
              <div>
                {list.map((p) => (
                  <Row
                    key={p.id}
                    lead={<Avatar name={p.name} uri={p.avatar ?? undefined} size={56} />}
                    title={p.name}
                    meta={fill(t("blocked", "since"), { date: longDate(p.since, locale) })}
                    trailing={<Button variant="link" busy={busy === p.id} label={t("blocked", "unblock")} onClick={() => unblock(p.id)} />}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </Loader>
    </SettingsPage>
  );
}
