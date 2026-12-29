import { useEffect, useRef, useState } from "react";
import { longDate, dateWords } from "@shared/dates";
import { errorText } from "@shared/errors";
import { MoreMenu } from "../../components/MoreMenu";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Button, Callout, ConfirmDialog, ErrorNote, Icon, Loader, RadioGroup, Row, Section, Status } from "../../components/ui";
import { api, type Movement, type PayoutAccount, type PayoutProvider, type RevenuePoint, type Wallet } from "../../lib/api";
import { useMutation, useQuery } from "../../lib/hooks";
import { formatXaf, formatXafShort, useI18n } from "../../lib/i18n";
import { normalizePhone } from "../../pass/api";

/** What the server accepts for one withdrawal. */
const MIN_PAYOUT = 100;

export default function Earnings() {
  const { t, locale } = useI18n();
  const xaf = (n: number) => formatXaf(n, locale);
  const query = useQuery((o) => api.getEarnings(o));
  const [withdrawing, setWithdrawing] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  return (
    <div className="screen">
      <TeacherHeader title={t("earnings", "title")} />
      <Loader query={query} skeleton="figures" page>
        {({ wallet, accounts, weekly, movements }) => {
          const usable = accounts.filter(ready);
          return (
            <div className="content">
              <div className="split">
                <div className="sections">
                  <section className="stack items-start">
                    <div>
                      <h2 className="t-label muted">{t("earnings", "available")}</h2>
                      <p className="t-display num">{xaf(wallet.available)}</p>
                      <p className="t-label muted">
                        {t("earnings", "nextAuto")} {dateWords(wallet.nextAutoPayout, locale)}
                      </p>
                    </div>
                    {usable.length && wallet.available >= MIN_PAYOUT ? <Button label={t("earnings", "withdraw")} onClick={() => setWithdrawing(true)} /> : null}
                    {sent ? (
                      <Callout icon="check-circle" tone="good">
                        {sent}
                      </Callout>
                    ) : null}
                    <div className="stats mt-md">
                      <div>
                        <span className="t-heading num block">{xaf(wallet.escrow)}</span>
                        <span className="t-label muted block">{t("earnings", "escrow")}</span>
                        <span className="t-label muted">{t("earnings", "escrowHint")}</span>
                      </div>
                      {wallet.inTransit ? (
                        <div>
                          <span className="t-heading num block">{xaf(wallet.inTransit)}</span>
                          <span className="t-label muted">{t("earnings", "inTransit")}</span>
                        </div>
                      ) : null}
                      <div>
                        <span className="t-heading num block">{xaf(wallet.monthTotal)}</span>
                        <span className="t-label muted block">{t("earnings", "monthTotal")}</span>
                        <span className="t-label muted">
                          {wallet.sessionsCompleted} {t("earnings", "sessionsCompleted")}
                        </span>
                      </div>
                    </div>
                  </section>

                  {weekly.some((d) => d.value > 0) ? (
                    <Section title={t("earnings", "analysisTitle")}>
                      <RevenueChart data={weekly} />
                    </Section>
                  ) : null}
                  <Movements first={movements} />
                </div>

                <aside className="aside-sticky">
                  <Accounts list={accounts} onChange={query.refetch} />
                  <Statements />
                </aside>
              </div>
              {withdrawing ? (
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
            </div>
          );
        }}
      </Loader>
    </div>
  );
}

const ready = (a: PayoutAccount) => a.verified && !a.needsReAdd && !a.availableFrom;

/** Weekly revenue: one series, one hue, no legend. The peak is labelled, a
 *  hovered bar shows its value, and a table carries the data for screen
 *  readers. */
function RevenueChart({ data }: { data: RevenuePoint[] }) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <>
      <div className="rev-plot" aria-hidden="true">
        {data.map((d) => (
          <div key={d.label} className="rev-col" onMouseEnter={() => setHover(d.label)} onMouseLeave={() => setHover(null)}>
            <div className="rev-bar-area">
              {d.label === hover ? (
                <span className="t-label rev-label num">{formatXaf(d.value, locale)}</span>
              ) : d.label === peak.label && !hover ? (
                <span className="t-label rev-label num">{formatXafShort(d.value)}</span>
              ) : null}
              {d.value ? <div className={`rev-bar${hover && hover !== d.label ? " dim" : ""}`} style={{ height: `${Math.max(3, (d.value / max) * 80)}%` }} /> : null}
            </div>
            <span className="t-label muted">{d.label}</span>
          </div>
        ))}
      </div>
      <table className="sr">
        <caption>{t("earnings", "analysisTitle")}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{formatXaf(d.value, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const FIRST = 5;

function Movements({ first }: { first: Movement[] }) {
  const { t, locale } = useI18n();
  const all = useMutation(async (_: void, o) => api.listMovements(o));
  const [rows, setRows] = useState<Movement[] | null>(null);
  const list = rows ?? first.slice(0, FIRST);
  return (
    <Section title={t("earnings", "historyTitle")}>
      {list.length === 0 ? <p className="t-body muted">{t("earnings", "noMovements")}</p> : null}
      {list.map((m) => (
        <div key={m.id} className="money-row">
          <span className="grow">
            <span className="t-subheading block">{m.title}</span>
            <span className="t-label muted">
              {dateWords(m.meta, locale)} · {m.state}
            </span>
          </span>
          <span className={`t-subheading num nowrap${m.amount > 0 ? " c-tertiary" : ""}`}>
            {m.amount < 0 ? "−" : "+"}
            {formatXaf(Math.abs(m.amount), locale)}
          </span>
        </div>
      ))}
      {all.error ? <ErrorNote>{errorText(all.error, locale)}</ErrorNote> : null}
      {!rows && first.length > FIRST ? (
        <Button variant="link" busy={all.pending} label={t("common", "seeAll")} onClick={async () => setRows((await all.run(undefined)) ?? null)} />
      ) : null}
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

  return (
    <Section title={t("earnings", "accountsTitle")} action={adding ? null : <Button variant="link" label={t("earnings", "add")} onClick={() => setAdding(true)} />}>
      {list.length === 0 && !adding ? <p className="t-body muted">{t("earnings", "noAccount")}</p> : null}
      {list.map((a) => (
        <Row
          key={a.id}
          title={a.name}
          meta={
            <>
              <span className="num">{a.masked}</span>
              {note(a) ? <span className="block">{note(a)}</span> : null}
              {a.isDefault && list.length > 1 ? (
                <span className="block">
                  <Status label={t("earnings", "isDefault")} />
                </span>
              ) : null}
            </>
          }
          trailing={
            <MoreMenu
              label={t("common", "more")}
              items={[
                ...(a.isDefault || !ready(a) ? [] : [{ icon: "check", label: t("earnings", "makeDefault"), onClick: async () => void ((await prefer.run(a.id)) && onChange()) }]),
                { icon: "delete-outline", label: t("common", "remove"), danger: true, onClick: () => setRemoving(a) },
              ]}
            />
          }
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
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (phone && (await add.run({ provider, number: phone }))) onAdded();
      }}
    >
      <RadioGroup className="options" label={t("earnings", "provider")}>
        {PROVIDERS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={provider === p.id} className={`choice${provider === p.id ? " on" : ""}`} onClick={() => setProvider(p.id)}>
            <span className="radio" aria-hidden="true" />
            <span className="t-body">{p.name}</span>
          </button>
        ))}
      </RadioGroup>
      <label className="field">
        <span className="label">{t("earnings", "number")}</span>
        <input className="input num" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="6 71 23 45 67" value={number} onChange={(e) => setNumber(e.target.value)} />
        <span className="hint">{t("earnings", "numberHint")}</span>
      </label>
      {add.error ? <ErrorNote>{errorText(add.error, locale)}</ErrorNote> : null}
      <div className="row gap-xl">
        <Button type="submit" busy={add.pending} disabled={!phone} label={t("earnings", "addCta")} />
        <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={onCancel} />
      </div>
    </form>
  );
}

function Statements() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.listStatements(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The tab opens inside the click so pop-up blockers allow it.
  const open = async (month: string) => {
    setBusy(month);
    setError(null);
    const tab = window.open("", "_blank");
    try {
      const { url } = await api.getStatementLink(month);
      if (tab) tab.location.href = url;
      else location.assign(url);
    } catch (e) {
      tab?.close();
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
            <p className="t-body muted">{t("earnings", "noStatements")}</p>
          ) : (
            <div>
              {list.map((s) => (
                <Row
                  key={s.month}
                  onClick={() => open(s.month)}
                  title={s.label}
                  meta={formatXaf(s.total, locale)}
                  trailing={busy === s.month ? <span className="spinner spinner-sm" /> : <Icon name="file-download" size={22} color="var(--primary)" />}
                />
              ))}
            </div>
          )
        }
      </Loader>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </Section>
  );
}

function Withdraw({
  wallet,
  accounts,
  onClose,
  onSent,
}: {
  wallet: Wallet;
  accounts: PayoutAccount[];
  onClose: () => void;
  onSent: (amount: number, account: PayoutAccount) => void;
}) {
  const { t, locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [account, setAccount] = useState(accounts.find((a) => a.isDefault) ?? accounts[0]);
  const [amount, setAmount] = useState(String(wallet.available));
  const pay = useMutation(api.requestPayout);
  useEffect(() => dialog.current?.showModal(), []);

  const value = Number(amount.replace(/\D/g, "")) || 0;
  const over = value > wallet.available;
  const under = value < MIN_PAYOUT;
  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="payout-title" onClose={onClose}>
      <form
        className="stack-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (over || under) return;
          const res = await pay.run({ accountId: account.id, amount: value });
          if (res) onSent(res.amount, account);
        }}
      >
        <h2 id="payout-title" className="t-heading">
          {t("earnings", "withdraw")}
        </h2>
        {accounts.length > 1 ? (
          <RadioGroup className="options" label={t("earnings", "destination")}>
            {accounts.map((a) => (
              <button key={a.id} type="button" role="radio" aria-checked={a.id === account.id} className={`choice${a.id === account.id ? " on" : ""}`} onClick={() => setAccount(a)}>
                <span className="radio" aria-hidden="true" />
                <span className="grow">
                  <span className="t-body block">{a.name}</span>
                  <span className="t-label muted num">{a.masked}</span>
                </span>
              </button>
            ))}
          </RadioGroup>
        ) : (
          <p className="t-body">
            {account.name} <span className="muted num">{account.masked}</span>
          </p>
        )}
        <label className="field">
          <span className="label">{t("earnings", "amount")}</span>
          <input className="input num" inputMode="numeric" value={amount} aria-invalid={over} onChange={(e) => setAmount(e.target.value)} />
          <span className={over || under ? "error-text" : "hint"}>{t("earnings", over ? "overMax" : under ? "underMin" : "wholeSessions")}</span>
        </label>
        {pay.error ? <ErrorNote>{errorText(pay.error, locale)}</ErrorNote> : null}
        <div className="dialog-actions">
          <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={onClose} />
          <Button type="submit" busy={pay.pending} disabled={over || under} label={t("earnings", "confirmTransfer")} />
        </div>
      </form>
    </dialog>
  );
}
