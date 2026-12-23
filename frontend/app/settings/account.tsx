import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Button, Card, Icon, Txt, type IconName, withFont } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

/* Name, sign-in method, sign-out and account deletion. Apple requires that
 * an app which creates accounts can also delete them (rule 5.1.1(v)). */
export default function AccountSettingsScreen() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const query = useQuery((o) => api.getSettings(o));
  const save = useMutation(api.updateSettings);

  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (query.data) setName(query.data.name);
  }, [query.data]);

  const confirmDelete = () =>
    Alert.alert(t("settings", "deleteConfirmTitle"), t("settings", "deleteConfirmBody"), [
      { text: t("common", "cancel"), style: "cancel" },
      {
        text: t("settings", "deleteCta"),
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteAccount();
            // The token is dead server-side now; clearing it routes to sign-in.
            await signOut();
          } catch {
            Alert.alert(t("settings", "saveError"));
          }
        },
      },
    ]);

  const submit = async () => {
    setSaved(false);
    if (await save.run({ name: name.trim() })) setSaved(true);
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("settings", "accountTitle")} />
      <Loader query={query}>
        {(acct) => (
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <View style={{ gap: spacing.sm }}>
              <Txt variant="label" color={colors.onSurfaceVariant}>
                {t("settings", "name")}
              </Txt>
              <TextInput
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setSaved(false);
                }}
                maxLength={120}
                style={withFont(s.input)}
              />
              {save.error ? (
                <Txt variant="label" color={colors.error}>
                  {t("settings", "saveError")}
                </Txt>
              ) : null}
              <Button
                label={saved ? t("settings", "saved") : t("settings", "save")}
                icon={saved ? "check" : undefined}
                disabled={save.pending || !name.trim() || name.trim() === acct.name}
                onPress={submit}
              />
            </View>

            <Card style={{ padding: 0, overflow: "hidden" }}>
              <Row icon="mail-outline" label={t("settings", "email")} value={acct.email} divider />
              <Row
                icon="key"
                label={t("settings", "signInMethod")}
                value={acct.oauth ? t("settings", "methodOAuth") : t("settings", "methodPassword")}
              />
            </Card>

            <Button
              full
              variant="outlined"
              icon="logout"
              label={t("settings", "signOut")}
              onPress={() => signOut()}
            />

            <Card style={{ gap: spacing.md }}>
              <Txt variant="subheading" color={colors.error}>
                {t("settings", "deleteTitle")}
              </Txt>
              <Txt variant="caption" color={colors.onSurfaceVariant}>
                {t("settings", "deleteBody")}
              </Txt>
              <Button
                variant="outlined"
                icon="delete-forever"
                label={t("settings", "deleteCta")}
                onPress={confirmDelete}
              />
            </Card>
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  value,
  divider,
}: {
  icon: IconName;
  label: string;
  value: string;
  divider?: boolean;
}) {
  return (
    <View style={[s.row, divider && s.divider]}>
      <Icon name={icon} size={20} color={colors.onSurfaceVariant} />
      <View style={{ flex: 1 }}>
        <Txt variant="micro" color={colors.onSurfaceVariant}>
          {label}
        </Txt>
        <Txt variant="body">{value}</Txt>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },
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
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  divider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
