/* The actions for each kind of record, shared by the list rows and the
 * detail pages. Anything that changes a person's account or money asks
 * first, in a dialog; anything that needs a reason asks for it there. */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MODE, useStore, useUser } from "./store";
import type { AdminUser, Application, Payment, Payout, QueueItem } from "./types";
import { subjectUserId } from "./format";

interface DialogSpec {
  title: string;
  body?: ReactNode;
  confirm: string;
  tone?: "primary" | "danger" | "ink";
  /** Minimum note length; 0 shows an optional note, undefined shows none. */
  note?: number;
  notePlaceholder?: string;
  check?: { label: string; disabled?: boolean; initial?: boolean };
  run: (note: string, checked: boolean) => Promise<void>;
}

export function ConfirmDialog({ spec, onClose }: { spec: DialogSpec; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(!!spec.check?.initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const submit = async () => {
    if (spec.note !== undefined && spec.note > 0 && note.trim().length < spec.note) {
      setError(`Write at least ${spec.note} characters: it goes in the audit trail.`);
      return;
    }
    setBusy(true);
    try {
      await spec.run(note.trim(), checked);
      ref.current?.close();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.stopPropagation()} aria-labelledby="dlg-title">
      <form method="dialog" className="dialog-body" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h2 id="dlg-title">{spec.title}</h2>
        {spec.body && <div className="muted">{spec.body}</div>}
        {spec.note !== undefined && (
          <>
            <label htmlFor="dlg-note" className="label">{spec.note > 0 ? "Note (required)" : "Note (optional)"}</label>
            <textarea
              id="dlg-note"
              rows={3}
              autoFocus
              value={note}
              placeholder={spec.notePlaceholder}
              onChange={(e) => { setNote(e.target.value); setError(""); }}
            />
          </>
        )}
        {spec.check && (
          <label className="check">
            <input type="checkbox" checked={checked} disabled={spec.check.disabled} onChange={(e) => setChecked(e.target.checked)} />
            {spec.check.label}
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className={`btn btn-${spec.tone ?? "primary"}`} disabled={busy}>
            {busy ? "Working…" : spec.confirm}
          </button>
          <button type="button" className="btn btn-line" onClick={() => { ref.current?.close(); onClose(); }} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** A button that opens a dialog. */
function Ask({ label, spec, className, disabled, title }: { label: string; spec: DialogSpec; className: string; disabled?: boolean; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} disabled={disabled} title={title} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {label}
      </button>
      {open && <ConfirmDialog spec={spec} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A button that runs at once and shows it is busy. */
function Do({ label, run, className }: { label: string; run: () => Promise<void>; className: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try { await run(); } catch { /* shown as a notice */ } finally { setBusy(false); }
      }}
    >
      {busy ? "Working…" : label}
    </button>
  );
}

const small = (tone: string) => `btn btn-${tone} btn-small`;

export function QueueActions({ item, size = "small" }: { item: QueueItem; size?: "small" | "big" }) {
  const { actions } = useStore();
  const target = useUser(subjectUserId(item));
  const cls = (tone: string) => (size === "small" ? small(tone) : `btn btn-${tone}`);
  if (item.status !== "open") {
    return <div className="row-actions"><Do label="Reopen" className={cls("line")} run={() => actions.reopen(item.id)} /></div>;
  }
  return (
    <div className="row-actions">
      <Ask
        label="Action"
        className={cls("primary")}
        spec={{
          title: "Action this item",
          body: "Say what you found and what you did. The note goes in the audit trail.",
          confirm: "Action",
          note: 5,
          notePlaceholder: "What you checked and what you did",
          check: target
            ? { label: target.suspended ? `${target.name} is already suspended` : `Also suspend ${target.name}`, disabled: target.suspended, initial: false }
            : undefined,
          run: (note, suspend) => actions.resolve(item.id, "actioned", note, suspend && target && !target.suspended ? target.id : undefined),
        }}
      />
      <Ask
        label="Dismiss"
        className={cls("line")}
        spec={{
          title: "Dismiss this item",
          body: "Nothing broke the rules. Say why, for the audit trail.",
          confirm: "Dismiss",
          tone: "ink",
          note: 5,
          run: (note) => actions.resolve(item.id, "dismissed", note),
        }}
      />
    </div>
  );
}

export function UserActions({ user, size = "small" }: { user: AdminUser; size?: "small" | "big" }) {
  const { actions } = useStore();
  if (user.role === "admin") return null;
  const cls = (tone: string) => (size === "small" ? small(tone) : `btn btn-${tone}`);
  return (
    <div className="row-actions">
      {user.suspended ? (
        <Ask label="Reinstate" className={cls("ink")} spec={{
          title: `Reinstate ${user.name}`,
          body: "They can sign in, book and message again. A teacher goes back into search.",
          confirm: "Reinstate", tone: "ink", note: 5,
          run: (note) => actions.suspend(user.id, false, note),
        }} />
      ) : (
        <Ask label="Suspend" className={cls("danger")} spec={{
          title: `Suspend ${user.name}`,
          body: "They are signed out at once and cannot book or message. A teacher leaves search.",
          confirm: "Suspend", tone: "danger", note: 5,
          run: (note) => actions.suspend(user.id, true, note),
        }} />
      )}
    </div>
  );
}

export function ApplicationActions({ app, size = "small" }: { app: Application; size?: "small" | "big" }) {
  const { actions } = useStore();
  const user = useUser(app.userId);
  if (app.status !== "pending") return null;
  const cls = (tone: string) => (size === "small" ? small(tone) : `btn btn-${tone}`);
  const noVideo = app.introVideoSeconds === null;
  const noId = !app.documents.some((d) => d.kind === "id");
  return (
    <div className="row-actions">
      <Ask
        label="Approve"
        className={cls("primary")}
        disabled={noVideo}
        title={noVideo ? "An approval needs an intro video" : undefined}
        spec={{
          title: `Approve ${user?.name ?? "this applicant"}`,
          body: <>Their teacher profile goes live in the app's search. They are paid the standard 5,000 XAF per full lesson; open the application to set another amount.{noId && <><br /><b>No ID document is attached.</b> Approve only if you checked their identity another way.</>}</>,
          confirm: "Approve", note: 0, notePlaceholder: "What you checked",
          run: (note) => actions.review(app.id, true, note),
        }}
      />
      <Ask label="Reject" className={cls("line")} spec={{
        title: `Reject ${user?.name ?? "this applicant"}`,
        body: "The note is sent to them, so say what to fix.",
        confirm: "Reject", tone: "ink", note: 5,
        run: (note) => actions.review(app.id, false, note),
      }} />
    </div>
  );
}

export function PayoutActions({ payout, size = "small" }: { payout: Payout; size?: "small" | "big" }) {
  const { actions } = useStore();
  const cls = (tone: string) => (size === "small" ? small(tone) : `btn btn-${tone}`);
  if (payout.status === "requested") {
    return (
      <div className="row-actions">
        <Ask label="Send now" className={cls("primary")} spec={{
          title: "Send this payout now",
          body: "It goes out through Fapshi now instead of on Friday. The payout balance must be funded.",
          confirm: "Send now",
          run: () => actions.sendPayout(payout.id),
        }} />
      </div>
    );
  }
  if (payout.status === "processing") {
    return <div className="row-actions"><Do label="Check status" className={cls("line")} run={() => actions.checkPayout(payout.id)} /></div>;
  }
  return null;
}

export function PaymentActions({ payment, size = "small" }: { payment: Payment; size?: "small" | "big" }) {
  const { actions } = useStore();
  const cls = (tone: string) => (size === "small" ? small(tone) : `btn btn-${tone}`);
  if (payment.status !== "pending") return null;
  return <div className="row-actions"><Do label="Check status" className={cls("line")} run={() => actions.checkPayment(payment.id)} /></div>;
}

export function RunPayoutsButton() {
  const { actions, state } = useStore();
  const waiting = state.payouts.filter((p) => p.status === "requested").length;
  return (
    <Ask
      label="Run payouts now"
      className="btn btn-primary btn-small"
      spec={{
        title: "Run the payout batch now",
        body: <>Every teacher with a payable balance is paid to their default account, as on Friday. {waiting} requested payout{waiting === 1 ? "" : "s"} waiting. {MODE === "live" && "It runs in the worker; refresh in a minute."}</>,
        confirm: "Run payouts",
        run: () => actions.runPayouts(),
      }}
    />
  );
}
