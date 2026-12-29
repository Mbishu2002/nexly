import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { MoreMenu, type MenuItem } from "@/components/MoreMenu";
import RevenueChart from "@/components/RevenueChart";
import { Body, Loader, Page } from "@/components/Screen";
import TeacherHeader from "@/components/TeacherHeader";
import { Button, Callout, Choice, ConfirmDialog, ErrorNote, Field, Icon, Row, Section, Sheet, Status, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { dateWords, longDate } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { openUrl } from "@/lib/files";
import { useFormatXaf, useI18n } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import { colors, spacing } from "@/lib/theme";
import type { Movement, PayoutAccount, PayoutProvider, Wallet } from "@/lib/api/types";

/** What the server accepts for one withdrawal. */
const MIN_PAYOUT = 100;

const ready = (a: PayoutAccount) => a.verified && !a.needsReAdd && !a.availableFrom;

export default function Earnings() {
  const { t, locale } = useI18n();
  const xaf = useFormatXaf();
  const query = useQuery((o) => api.getEarnings(o));
  const [withdrawing, setWithdrawing] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  return (
    <Page>
      <TeacherHeader title={t("earnings", "title")} />
      <Loader query={query} skeleton="figures" page>
        {({ wallet, accounts, weekly, movements }) => {
          const usable = accounts.filter(ready);
          return (
            <Body>
              <View style={{ gap: spacing.lg }}>
                <View>
                  <Txt variant="label" muted>
                    {t("earnings", "available")}
                  </Txt>
                  <Txt variant="display">{xaf(wallet.available)}</Txt>
                  <Txt variant="label" muted>
                    {t("earnings", "nextAuto")} {dateWords(wallet.nextAutoPayout, locale)}
                  </Txt>
                </View>
                {usable.length && wallet.available >= MIN_PAYOUT ? <Button label={t("earnings", "withdraw")} onPress={() => setWithdrawing(true)} style={{ alignSelf: "flex-start" }} /> : null}
                {sent ? (
                  <Callout icon="check-circle" tone="good">
                    {sent}
                  </Callout>
                ) : null}
                <View style={s.figures}>
                  <Figure value={xaf(wallet.escrow)} label={t("earnings", "escrow")} hint={t("earnings", "escrowHint")} />
                  {wallet.inTransit ? <Figure value={xaf(wallet.inTransit)} label={t("earnings", "inTransit")} /> : null}
                  <Figure value={xaf(wallet.monthTotal)} label={t("earnings", "monthTotal")} hint={`${wallet.sessionsCompleted} ${t("earnings", "sessionsCompleted")}`} />
                </View>
              </View>

              {weekly.some((d) => d.value > 0) ? (
                <Section title={t("earnings", "analysisTitle")}>
                  <RevenueChart data={weekly} />
                </Section>
              ) : null}
              <Movements first={movements} />
              <Accounts list={accounts} onChange={query.refetch} />
              <Statements />

              {withdrawing && usable.length ? (
                <Withdraw
                  wallet={wallet}
                  accounts={usable}
                  onClose={() => setWithdrawing(false)}
                  onSent={(amount, account) => {
                    setWithdrawing(false);
                    setSent(`${t("earnings", "requestedTitle")}: ${xaf(amount)}, ${account.name} ${account.masked}.`);
                    query.refetch();
                  }}
                />
              ) : null}
            </Body>
          );
        }}
      </Loader>
    </Page>
  );
}

function Figure({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <View style={{ flexBasis: "45%", flexGrow: 1 }}>
      <Txt variant="heading">{value}</Txt>
      <Txt variant="label" muted>
        {label}
      </Txt>
      {hint ? (
        <Txt variant="label" muted>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const FIRST = 5;

function Movements({ first }: { first: Movement[] }) {
  const { t, locale } = useI18n();
  const xaf = useFormatXaf();
  const all = useMutation(async (_: void, o) => api.listMovements(o));
  const [rows, setRows] = useState<Movement[] | null>(null);
  const list = rows ?? first.slice(0, FIRST);
  return (
    <Section title={t("earnings", "historyTitle")}>
      {list.length === 0 ? <Txt muted>{t("earnings", "noMovements")}</Txt> : null}
      {list.map((m) => (
        <Row
          key={m.id}
          title={m.title}
          meta={`${dateWords(m.meta, locale)} · ${m.state}`}
          trailing={
            <Txt variant="subheading" color={m.amount > 0 ? colors.tertiary : undefined}>
              {m.amount < 0 ? "−" : "+"}
              {xaf(Math.abs(m.amount))}
            </Txt>
          }
        />
      ))}
      {all.error ? <ErrorNote>{errorText(all.error, locale)}</ErrorNote> : null}
      {!rows && first.length > FIRST ? <Button variant="text" busy={all.pending} label={t("common", "seeAll")} onPress={async () => setRows((await all.run(undefined)) ?? null)} /> : null}
    </Section>
  );
}

function Accounts({ list, onChange }: { list: PayoutAccount[]; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<PayoutAccount | null>(null);
  const prefer = useMutation((id: string) => api.setDefaultPayoutAccount(id));
  const remove = useMutation(async (id: string) => {
    await api.removePayoutAccount(id);
    return true;
  });
  const note = (a: PayoutAccount) =>
    a.needsReAdd
      ? t("earnings", "needsReAdd")
      : a.availableFrom
        ? fill(t("earnings", "availableFrom"), { date: longDate(a.availableFrom, locale) })
        : a.verified
          ? null
          : t("earnings", "notVerified");
  const menu = (a: PayoutAccount): MenuItem[] => [
    ...(a.isDefault || !ready(a)
      ? []
      : [
          {
            icon: "check" as const,
            label: t("earnings", "makeDefault"),
            onPress: async () => {
              if (await prefer.run(a.id)) onChange();
            },
          },
        ]),
    { icon: "delete-outline", label: t("common", "remove"), danger: true, onPress: () => setRemoving(a) },
  ];

  return (
    <Section title={t("earnings", "accountsTitle")} action={adding ? null : <Button variant="text" label={t("earnings", "add")} onPress={() => setAdding(true)} />}>
      {list.length === 0 && !adding ? <Txt muted>{t("earnings", "noAccount")}</Txt> : null}
      {list.map((a) => (
        <Row
          key={a.id}
          title={a.name}
          meta={
            <>
              <Txt variant="label" muted>
                {a.masked}
              </Txt>
              {note(a) ? (
                <Txt variant="label" muted>
                  {note(a)}
                </Txt>
              ) : null}
              {a.isDefault && list.length > 1 ? <Status label={t("earnings", "isDefault")} /> : null}
            </>
          }
          trailing={<MoreMenu title={`${a.name} ${a.masked}`} items={menu(a)} />}
        />
      ))}
      {prefer.error ? <ErrorNote>{errorText(prefer.error, locale)}</ErrorNote> : null}
      {adding ? (
        <AddAccount
          onCancel={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            onChange();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title={t("earnings", "removeTitle")}
        body={`${removing?.name ?? ""} ${removing?.masked ?? ""}`}
        confirm={t("common", "remove")}
        keep={t("common", "cancel")}
        busy={remove.pending}
        error={remove.error ? errorText(remove.error, locale) : null}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!(await remove.run(removing!.id))) return;
          setRemoving(null);
          onChange();
        }}
      />
    </Section>
  );
}

const PROVIDERS: { id: PayoutProvider; name: string }[] = [
  { id: "mtn_momo", name: "MTN Mobile Money" },
  { id: "orange_money", name: "Orange Money" },
];

function AddAccount({ onCancel, onAdded }: { onCancel: () => void; onAdded: () => void }) {
  const { t, locale } = useI18n();
  const [provider, setProvider] = useState<PayoutProvider>("mtn_momo");
  const [number, setNumber] = useState("");
  const add = useMutation(api.addPayoutAccount);
  const phone = normalizePhone(number);
  return (
    <View style={{ gap: spacing.lg }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("earnings", "provider")}>
        {PROVIDERS.map((p) => (
          <Choice key={p.id} title={p.name} selected={provider === p.id} onPress={() => setProvider(p.id)} />
        ))}
      </View>
      <Field label={t("earnings", "number")} hint={t("earnings", "numberHint")} keyboardType="phone-pad" placeholder="6 71 23 45 67" value={number} onChangeText={setNumber} />
      {add.error ? <ErrorNote>{errorText(add.error, locale)}</ErrorNote> : null}
      <View style={s.actions}>
        <Button
          busy={add.pending}
          disabled={!phone}
          label={t("earnings", "addCta")}
          onPress={async () => {
            if (phone && (await add.run({ provider, number: phone }))) onAdded();
          }}
        />
        <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={onCancel} />
      </View>
    </View>
  );
}

function Statements() {
  const { t, locale } = useI18n();
  const xaf = useFormatXaf();
  const query = useQuery((o) => api.listStatements(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (month: string) => {
    setBusy(month);
    setError(null);
    try {
      await openUrl((await api.getStatementLink(month)).url);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title={t("earnings", "statementsTitle")}>
      <Loader query={query}>
        {(list) =>
          list.length === 0 ? (
            <Txt muted>{t("earnings", "noStatements")}</Txt>
          ) : (
            <View>
              {list.map((x) => (
                <Row
                  key={x.month}
                  onPress={() => open(x.month)}
                  title={x.label}
                  meta={xaf(x.total)}
                  trailing={busy === x.month ? <ActivityIndicator color={colors.primary} /> : <Icon name="file-download" size={22} color={colors.primary} />}
                />
              ))}
            </View>
          )
        }
      </Loader>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </Section>
  );
}

function Withdraw({ wallet, accounts, onClose, onSent }: { wallet: Wallet; accounts: PayoutAccount[]; onClose: () => void; onSent: (amount: number, account: PayoutAccount) => void }) {
  const { t, locale } = useI18n();
  const [account, setAccount] = useState(accounts.find((a) => a.isDefault) ?? accounts[0]);
  const [amount, setAmount] = useState(String(wallet.available));
  const pay = useMutation(api.requestPayout);
  const value = Number(amount.replace(/\D/g, "")) || 0;
  const over = value > wallet.available;
  const under = value < MIN_PAYOUT;
  return (
    <Sheet
      open
      title={t("earnings", "withdraw")}
      onClose={onClose}
      footer={
        <>
          {pay.error ? <ErrorNote>{errorText(pay.error, locale)}</ErrorNote> : null}
          <Button
            full
            busy={pay.pending}
            disabled={over || under}
            label={t("earnings", "confirmTransfer")}
            onPress={async () => {
              const res = await pay.run({ accountId: account.id, amount: value });
              if (res) onSent(res.amount, account);
            }}
          />
        </>
      }
    >
      <View style={{ gap: spacing.lg }}>
        {accounts.length > 1 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={t("earnings", "destination")}>
            {accounts.map((a) => (
              <Choice key={a.id} title={a.name} meta={a.masked} selected={a.id === account.id} onPress={() => setAccount(a)} />
            ))}
          </View>
        ) : (
          <Txt>
            {account.name} <Txt muted>{account.masked}</Txt>
          </Txt>
        )}
        <Field
          label={t("earnings", "amount")}
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
          error={over ? t("earnings", "overMax") : under ? t("earnings", "underMin") : null}
          hint={t("earnings", "wholeSessions")}
        />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  figures: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xl },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xl },
});
