import { useState } from "react";
import { View } from "react-native";
import { Body, Loader } from "@/components/Screen";
import { SettingsPage } from "@/components/SettingsPage";
import { Avatar, Button, Empty, ErrorNote, Row, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { longDate } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { layout } from "@/lib/theme";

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
          <Body tight>
            <Txt muted>{t("blocked", "lead")}</Txt>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            {list.length === 0 ? (
              <Empty icon="person-off">{t("blocked", "empty")}</Empty>
            ) : (
              <View>
                {list.map((p) => (
                  <Row
                    key={p.id}
                    lead={<Avatar name={p.name} uri={p.avatar} size={layout.lead} />}
                    title={p.name}
                    meta={fill(t("blocked", "since"), { date: longDate(p.since, locale) })}
                    trailing={<Button variant="text" busy={busy === p.id} label={t("blocked", "unblock")} onPress={() => unblock(p.id)} />}
                  />
                ))}
              </View>
            )}
          </Body>
        )}
      </Loader>
    </SettingsPage>
  );
}
