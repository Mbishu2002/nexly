import { useRef, useState } from "react";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Button, Card, Chip, Icon, Loader, SectionHeader } from "../../components/ui";
import { api, type RevenuePoint } from "../../lib/api";
import { openUrl } from "../../lib/files";
import { useQuery } from "../../lib/hooks";
import { formatXaf, formatXafShort, useI18n } from "../../lib/i18n";

/** Matches frontend/lib/theme.ts `chart`. */
const CHART = { sequential: "#295ea8", categorical: ["#295ea8", "#a04100"] };
const PLOT_HEIGHT = 108;

/** Weekly revenue: one series, one hue, no legend. Only the peak is labelled;
 *  every bar shows its value on hover/focus, and a table carries the data
 *  for screen readers. */
function RevenueChart({ data }: { data: RevenuePoint[] }) {
  const { t, locale } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  if (data.length === 0) return null;
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <div className="stack">
      <div className="rev-plot" aria-hidden="true">
        <div className="rev-grid" style={{ bottom: PLOT_HEIGHT + 22 - 1 }} />
        {data.map((d) => {
          const shown = d.label === peak.label || d.label === hover;
          return (
            <div
              key={d.label}
              className="rev-col"
              onMouseEnter={() => setHover(d.label)}
              onMouseLeave={() => setHover(null)}
            >
              <div className="rev-bar-area" style={{ height: PLOT_HEIGHT + 18 }}>
                {shown ? (
                  <span className={`t-micro rev-label${d.label === hover && d.label !== peak.label ? " rev-tip" : ""}`}>
                    {d.label === hover ? formatXaf(d.value, locale) : formatXafShort(d.value)}
                  </span>
                ) : null}
                <div
                  className="rev-bar"
                  style={{
                    height: Math.max(4, (d.value / max) * PLOT_HEIGHT),
                    background: CHART.sequential,
                    opacity: hover && hover !== d.label ? 0.55 : 1,
                  }}
                />
              </div>
              <span className="t-caption muted">{d.label}</span>
            </div>
          );
        })}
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
      <p className="t-caption muted">
        {t("earnings", "chartCaption")} {formatXafShort(peak.value)} {t("earnings", "chartIn")} {peak.label}
      </p>
    </div>
  );
}

export default function Earnings() {
  const { t, locale } = useI18n();
  const xaf = (n: number) => formatXaf(n, locale);
  const query = useQuery((o) => api.getEarnings(o));
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState("");
  const [requested, setRequested] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState(false);

  // This month's statement as a PDF, through a short-lived signed link.
  const openStatement = async () => {
    setReceiptBusy(true);
    setReceiptError(false);
    // Open the tab inside the click so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    try {
      const { url } = await api.getStatementLink();
      if (tab) tab.location.href = url;
      else openUrl(url);
    } catch {
      tab?.close();
      setReceiptError(true);
    } finally {
      setReceiptBusy(false);
    }
  };

  const closeSheet = () => {
    dialog.current?.close();
    setRequested(false);
    setPayError(false);
  };

  return (
    <div className="screen">
      <TeacherHeader />
      <Loader query={query}>
        {(data) => {
          const { wallet, accounts, weekly, sources, movements } = data;
          const primary = accounts[0];
          const amountNum = Number(amount.replace(/\D/g, "")) || 0;
          const overMax = amountNum > wallet.available;

          const confirm = async () => {
            if (!primary) return;
            setPaying(true);
            setPayError(false);
            try {
              await api.requestPayout({ accountId: primary.id, amount: amountNum });
              setRequested(true);
              query.refetch();
            } catch {
              setPayError(true);
            } finally {
              setPaying(false);
            }
          };

          return (
            <div className="content content-tight">
              <div className="stack-sm">
                <h1 className="t-title">{t("earnings", "title")}</h1>
                <p className="t-caption muted">{t("earnings", "lead")}</p>
              </div>

              <div className="split">
                <div className="stack-lg">
                  {/* Hero number: the headline figure gets no chart, just weight. */}
                  <div className="hero stack">
                    <div className="row">
                      <Icon name="account-balance-wallet" size={19} color="var(--on-primary-container)" />
                      <span className="t-label" style={{ color: "var(--primary-fixed)" }}>{t("earnings", "available")}</span>
                    </div>
                    <p className="t-display num" style={{ color: "var(--on-primary)", fontSize: 34, lineHeight: "40px" }}>{xaf(wallet.available)}</p>
                    <div className="row">
                      <Icon name="event-available" size={14} color="var(--primary-fixed-dim)" />
                      <span className="t-caption" style={{ color: "var(--primary-fixed-dim)" }}>
                        {t("earnings", "nextAuto")} {wallet.nextAutoPayout}
                      </span>
                    </div>
                    <Button
                      full
                      variant="tonal"
                      icon="bolt"
                      label={t("earnings", "requestPayout")}
                      disabled={!primary}
                      onClick={() => {
                        setAmount(String(wallet.available));
                        setRequested(false);
                        dialog.current?.showModal();
                      }}
                    />
                    <div className="row">
                      <Icon name="check-circle" size={13} color="var(--tertiary-fixed-dim)" />
                      <span className="t-caption" style={{ color: "var(--primary-fixed)" }}>{t("earnings", "noFees")}</span>
                    </div>
                  </div>

                  <div className="grid grid-2">
                    <Card className="stack-sm">
                      <div className="row">
                        <Icon name="lock-clock" size={15} color="var(--secondary)" />
                        <span className="t-micro muted">{t("earnings", "escrow")}</span>
                      </div>
                      <p className="t-heading num">{xaf(wallet.escrow)}</p>
                      <p className="t-caption muted">{t("earnings", "escrowHint")}</p>
                    </Card>
                    <Card className="stack-sm">
                      <div className="row">
                        <Icon name="trending-up" size={15} color="var(--tertiary)" />
                        <span className="t-micro muted">{t("earnings", "monthTotal")}</span>
                      </div>
                      <p className="t-heading num">{xaf(wallet.monthTotal)}</p>
                      <p className="t-caption muted">
                        {wallet.sessionsCompleted} {t("earnings", "sessionsCompleted")}
                      </p>
                    </Card>
                  </div>

                  <section>
                    <SectionHeader title={t("earnings", "analysisTitle")} trailing={wallet.monthLabel} />
                    <Card className="stack">
                      {wallet.trend ? <div><Chip label={wallet.trend} tone="tertiary" icon="trending-up" /></div> : null}
                      <RevenueChart data={weekly} />
                    </Card>
                  </section>

                  <section>
                    <SectionHeader title={t("earnings", "sourcesTitle")} />
                    <Card className="stack">
                      {/* Two categories: the fixed categorical pair, by entity,
                          direct-labelled so identity is never colour-alone. */}
                      <div className="share-bar" role="presentation">
                        {sources.map((src, i) => (
                          <div
                            key={src.id}
                            style={{ flex: src.share, background: CHART.categorical[i % CHART.categorical.length] }}
                            title={`${src.label} · ${Math.round(src.share * 100)}%`}
                          />
                        ))}
                      </div>
                      {sources.map((src, i) => (
                        <div key={src.id} className="row">
                          <span className="swatch" style={{ background: CHART.categorical[i % CHART.categorical.length] }} />
                          <span className="t-label grow">{src.label}</span>
                          <span className="t-label muted">{Math.round(src.share * 100)}%</span>
                          <span className="t-label bold num">{xaf(src.amount)}</span>
                        </div>
                      ))}
                    </Card>
                  </section>

                  <section>
                    <SectionHeader title={t("earnings", "historyTitle")} />
                    <Card className="list">
                      {movements.map((m) => {
                        const out = m.amount < 0;
                        return (
                          <div key={m.id} className="list-row">
                            <span
                              className="tile tile-sm"
                              style={{ background: out ? "var(--surface-high)" : "var(--primary-fixed)" }}
                            >
                              <Icon name={m.icon} size={17} color={out ? "var(--on-surface-variant)" : "var(--primary)"} />
                            </span>
                            <div className="grow stack-sm" style={{ gap: 2 }}>
                              <p className="t-label clamp1" style={{ fontWeight: 600 }}>{m.title}</p>
                              <p className="t-caption muted">{m.meta}</p>
                            </div>
                            <div className="stack-sm" style={{ alignItems: "flex-end", gap: 2 }}>
                              <span className="t-label bold num" style={{ color: out ? "var(--on-surface-variant)" : "var(--tertiary)" }}>
                                {out ? "−" : "+"}
                                {xaf(Math.abs(m.amount))}
                              </span>
                              <span className="t-caption muted">{m.state}</span>
                            </div>
                          </div>
                        );
                      })}
                    </Card>
                  </section>
                </div>

                <aside className="aside-sticky">
                  <section>
                    <SectionHeader title={t("earnings", "accountsTitle")} />
                    <div className="stack">
                      {accounts.map((a) => (
                        <Card key={a.id} className="row" >
                          <span
                            className="account-badge"
                            style={{ background: a.id === "orange" ? "var(--secondary-container)" : "var(--primary)" }}
                          >
                            {a.initial}
                          </span>
                          <div className="grow stack-sm" style={{ gap: 2 }}>
                            <div className="row">
                              <span className="t-subheading">{a.name}</span>
                              <Chip label={a.tag} tone={a.id === "mtn" ? "primary" : "neutral"} />
                            </div>
                            <span className="t-caption muted">{a.masked}</span>
                            {a.verified ? (
                              <span className="row t-caption" style={{ color: "var(--tertiary)", gap: 4 }}>
                                <Icon name="security" size={13} />
                                {t("earnings", "verifiedCni")}
                              </span>
                            ) : null}
                          </div>
                        </Card>
                      ))}
                    </div>
                  </section>

                  <Card className="stack">
                    <div className="row">
                      <Icon name="verified-user" size={18} color="var(--tertiary)" />
                      <span className="t-subheading grow">{t("earnings", "complianceTitle")}</span>
                      <Chip label={t("earnings", "complianceTag")} tone="tertiary" />
                    </div>
                    <p className="t-caption muted">{t("earnings", "complianceBody")}</p>
                    {receiptError ? <p className="error-text" role="alert">{t("earnings", "receiptError")}</p> : null}
                    <Button variant="outlined" full icon="download" busy={receiptBusy} label={t("earnings", "downloadReceipt")} onClick={openStatement} />
                  </Card>
                </aside>
              </div>

              <dialog ref={dialog} className="dialog" aria-labelledby="payout-title" onClose={() => setRequested(false)}>
                {requested && primary ? (
                  <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
                    <span className="success-icon">
                      <Icon name="check" size={32} color="var(--on-primary)" />
                    </span>
                    <h2 id="payout-title" className="t-title">{t("earnings", "requestedTitle")}</h2>
                    <p className="t-label muted">
                      {xaf(amountNum)} → {primary.name} ({primary.masked.split(" • ")[0]}).
                      <br />
                      {t("earnings", "requestedBody")}
                    </p>
                    <Button full label={t("common", "close")} onClick={closeSheet} />
                  </div>
                ) : primary ? (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!overMax && amountNum > 0) void confirm();
                    }}
                  >
                    <div className="row-top">
                      <div className="grow">
                        <h2 id="payout-title" className="t-heading">{t("earnings", "withdrawTitle")}</h2>
                        <p className="t-caption muted">{t("earnings", "withdrawSubtitle")}</p>
                      </div>
                      <button type="button" className="icon-btn" aria-label={t("common", "close")} onClick={closeSheet}>
                        <Icon name="close" size={22} />
                      </button>
                    </div>
                    <span className="t-micro muted">{t("earnings", "destination")}</span>
                    <div className="row dest">
                      <span className="account-badge" style={{ background: "var(--primary)" }}>{primary.initial}</span>
                      <div className="grow">
                        <p className="t-label" style={{ fontWeight: 600 }}>{primary.name}</p>
                        <p className="t-caption muted">{primary.masked}</p>
                      </div>
                      <Icon name="check-circle" size={19} color="var(--tertiary)" />
                    </div>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <label htmlFor="payout-amount" className="t-micro muted">{t("earnings", "amount")}</label>
                      <button type="button" className="link-btn t-micro" onClick={() => setAmount(String(wallet.available))}>
                        {t("earnings", "max")} : {xaf(wallet.available)}
                      </button>
                    </div>
                    <div className={`amount-field${overMax ? " invalid" : ""}`}>
                      <input
                        id="payout-amount"
                        inputMode="numeric"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        aria-invalid={overMax}
                        aria-describedby="payout-hint"
                      />
                      <span className="t-subheading muted">FCFA</span>
                    </div>
                    {overMax ? (
                      <p id="payout-hint" className="error-text">{t("earnings", "overMax")}</p>
                    ) : (
                      <div id="payout-hint" className="row t-micro" style={{ justifyContent: "space-between" }}>
                        <span className="regular muted">{t("earnings", "fees")}</span>
                        <span style={{ color: "var(--tertiary)" }}>{t("common", "free")} (0 FCFA)</span>
                      </div>
                    )}
                    {payError ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
                    <Button full type="submit" icon="bolt" busy={paying} disabled={overMax || amountNum === 0} label={t("earnings", "confirmTransfer")} />
                  </form>
                ) : null}
              </dialog>
            </div>
          );
        }}
      </Loader>
    </div>
  );
}
