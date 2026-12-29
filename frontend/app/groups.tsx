import { View } from "react-native";
import { AppBar } from "@/components/AppBar";
import { Body, Loader, Page } from "@/components/Screen";
import { Chevron, DateBadge, Empty, Row, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";

/** Small-group classes. A row opens the session, where one joins or leaves. */
export default function Groups() {
  const { t, fill } = useI18n();
  const query = useQuery((o) => api.listGroupSessions(o));
  return (
    <Page>
      <AppBar title={t("groups", "title")} fallback="/lessons" />
      <Body tight>
        <Txt muted>{t("groups", "lead")}</Txt>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="groups">{t("groups", "empty")}</Empty>
            ) : (
              <>
                <View>
                  {list.map((g) => {
                    const seats = g.seatsLeft <= 0 ? t("groups", "full") : g.seatsLeft === 1 ? t("groups", "oneSeat") : fill(t("groups", "seatsLeft"), { n: g.seatsLeft });
                    return (
                      <Row
                        key={g.id}
                        to={`/group/${g.id}`}
                        lead={<DateBadge iso={g.date} strong={g.joined} />}
                        title={g.topic}
                        meta={
                          <>
                            <Txt variant="label" muted>
                              {g.teacher}
                            </Txt>
                            <Txt variant="label" muted>
                              <Txt variant="label" bold>
                                {g.time}
                              </Txt>{" "}
                              · {g.duration} min{g.joined ? "" : ` · ${seats}`}
                            </Txt>
                            {g.joined ? <Status label={t("groups", "joined")} /> : null}
                          </>
                        }
                        trailing={<Chevron />}
                      />
                    );
                  })}
                </View>
                <Txt variant="label" muted>
                  {fill(t("groups", "times"), { tz: zoneLabel(list[0].tz) })}
                </Txt>
              </>
            )
          }
        </Loader>
      </Body>
    </Page>
  );
}
