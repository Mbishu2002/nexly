import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { useRouter } from "expo-router";
import { ChipRow } from "@/components/ChipRow";
import { Body, Loader, Page } from "@/components/Screen";
import { SearchField } from "@/components/SearchField";
import TeacherHeader from "@/components/TeacherHeader";
import { Avatar, Button, Empty, IconButton, Row, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, layout } from "@/lib/theme";
import type { RosterStatus } from "@/lib/api/types";

/* Say nothing for someone learning regularly: that is the normal state. */
const TONE: Record<RosterStatus, "good" | "soon" | "neutral" | null> = { active: null, pending: "soon", new: "good", inactive: "neutral" };

const WEB = (process.env.EXPO_PUBLIC_WEB_URL || "https://nexly.app").replace(/\/$/, "");

export default function Roster() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [filter, setFilter] = useState("all");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(id);
  }, [input]);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const filters = useQuery((o) => api.listRosterFilters(o));
  const learners = useQuery((o) => api.listLearners({ ...o, status: filter, query: search }), [filter, search], { keep: true });

  // Straight into the conversation when one exists, else the learner's page.
  const openChat = async (id: string) => {
    const detail = await api.getLearner(id, { locale }).catch(() => null);
    router.push(detail?.threadId ? `/chat/${detail.threadId}` : `/student/${id}`);
  };
  // The public page, where new learners sign up and book.
  const invite = () => Share.share({ message: `${WEB}/t/${profile.data!.id}` }).catch(() => {});

  return (
    <Page>
      <TeacherHeader title={t("roster", "header")} />
      <Body tight>
        <View>
          <SearchField value={input} onChange={setInput} placeholder={t("roster", "searchPlaceholder")} />
          <Button variant="text" disabled={!profile.data} label={t("roster", "share")} onPress={invite} />
          <Loader query={filters} skeleton="chips">
            {(list) => <ChipRow items={list.map((f) => ({ id: f.id, label: `${f.label} (${f.count})` }))} value={filter} onChange={setFilter} />}
          </Loader>
        </View>
        <Loader query={learners}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="group-off">{t("roster", "empty")}</Empty>
            ) : (
              <View>
                {list.map((l) => (
                  <View key={l.id} style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={{ flex: 1 }}>
                      <Row
                        to={`/student/${l.id}`}
                        lead={<Avatar name={l.name} uri={l.avatar} size={layout.lead} />}
                        title={l.name}
                        meta={
                          <>
                            <Txt variant="label" muted numberOfLines={1}>
                              {l.when} · {l.progressLabel}
                            </Txt>
                            {TONE[l.status] ? <Status label={l.statusLabel} tone={TONE[l.status]!} /> : null}
                            {l.note ? (
                              <Txt variant="label" muted numberOfLines={1}>
                                {l.note}
                              </Txt>
                            ) : null}
                          </>
                        }
                        trailing={<View />}
                      />
                    </View>
                    <IconButton name="chat-bubble-outline" color={colors.primary} label={`${t("common", "message")}: ${l.name}`} onPress={() => openChat(l.id)} style={{ marginRight: -11 }} />
                  </View>
                ))}
              </View>
            )
          }
        </Loader>
      </Body>
    </Page>
  );
}
