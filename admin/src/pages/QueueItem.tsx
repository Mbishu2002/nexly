import { useState } from "react";
import { ago, CATEGORY, dateTime, queueTitle, REASON, SUBJECT, subjectUserId, label } from "../format";
import { Link } from "../router";
import { useStore, useUser } from "../store";
import type { QueueItem } from "../types";
import { DetailHead, Facts, NotFound, Person, RowLink, StatusPill, Timeline, type Step } from "../ui";
import { SlaPill } from "./Queue";

export function QueueItemPage({ params }: { params: Record<string, string> }) {
  const { state } = useStore();
  const item = state.queue.find((q) => q.id === params.id);
  if (!item) return <NotFound what="queue item" back="/queue" backLabel="Moderation queue" />;

  const aboutId = subjectUserId(item);
  const others = state.queue
    .filter((q) => q.id !== item.id && subjectUserId(q) === aboutId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const steps: Step[] = [
    { at: item.createdAt, tone: "info", label: item.kind === "report" ? "Report received" : "Flagged by the classifier" },
    ...state.audit
      .filter((a) => a.target === item.id)
      .reverse()
      .map((a): Step => ({
        at: a.at,
        tone: a.action === "queue.actioned" ? "ok" : a.action === "queue.reopened" ? "warn" : "quiet",
        label: `${a.action === "queue.actioned" ? "Actioned" : a.action === "queue.dismissed" ? "Dismissed" : "Reopened"} by ${a.actor}`,
        note: a.note || undefined,
      })),
  ];
  if (item.status === "open") steps.push({ tone: "warn", label: <>Waiting for a moderator · <SlaPill item={item} /></> });

  return (
    <div className="page">
      <DetailHead
        back="/queue"
        backLabel="Moderation queue"
        eyebrow={`${item.kind === "report" ? "Report" : `Classifier flag · ${label(SUBJECT, item.subjectType)}`} · ${item.id}`}
        title={queueTitle(item)}
        status={item.status === "open" ? <SlaPill item={item} /> : <StatusPill status={item.status} />}
      />

      <div className="detail-body">
        <section className="card col-scroll" aria-label="Details">
          <ItemFacts item={item} />
          <h2 className="sub">{item.kind === "report" ? "What they wrote" : "What was flagged"}</h2>
          <blockquote className="quote">{item.kind === "report" ? item.detail : item.excerpt}</blockquote>
          <Decision item={item} />
        </section>

        <div className="col">
          <section className="card">
            <h2>History</h2>
            <Timeline steps={steps} />
          </section>
          <section className="card table-card fill">
            <h2 className="card-pad">Other items about this person</h2>
            {others.length === 0 ? (
              <p className="muted card-pad">None. This is the first.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th scope="col">Item</th><th scope="col">Received</th><th scope="col">Status</th></tr>
                  </thead>
                  <tbody>
                    {others.map((q) => (
                      <RowLink key={q.id} to={`/queue/${q.id}`}>
                        <th scope="row">
                          <Link to={`/queue/${q.id}`} className="row-title">{queueTitle(q)}</Link>
                          <span className="muted small block">{q.id}</span>
                        </th>
                        <td className="nowrap">{ago(q.createdAt)}</td>
                        <td><StatusPill status={q.status} /></td>
                      </RowLink>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function ItemFacts({ item }: { item: QueueItem }) {
  const { state } = useStore();
  const aboutId = subjectUserId(item);
  const prior = state.queue.filter((q) => q.id !== item.id && subjectUserId(q) === aboutId && q.status === "actioned").length;
  const priorText = prior ? `${prior} earlier actioned item${prior > 1 ? "s" : ""}` : "No earlier actions";
  const received: [string, React.ReactNode] = ["Received", `${dateTime(item.createdAt)} (${ago(item.createdAt)})`];

  if (item.kind === "report") {
    return (
      <Facts rows={[
        received,
        ["Reported by", <Person id={item.reporterId} />],
        ["About", <Person id={item.reportedUserId} sub={priorText} />],
        ["Lesson", <>{item.lessonTopic} <span className="muted">· {item.lessonRef}</span></>],
        ["Reason", label(REASON, item.reason)],
      ]} />
    );
  }
  return (
    <Facts rows={[
      received,
      ["Author", <Person id={item.userId} sub={priorText} />],
      ["Where", label(SUBJECT, item.subjectType)],
      ["Category", label(CATEGORY, item.category)],
      ["Score", <>{item.score.toFixed(2)} <span className="muted">· {item.source === "hosted" ? "hosted classifier" : "built-in heuristic"}</span></>],
    ]} />
  );
}

function Decision({ item }: { item: QueueItem }) {
  const { actions } = useStore();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [suspend, setSuspend] = useState(false);
  const [error, setError] = useState("");
  const target = useUser(subjectUserId(item));

  if (item.status !== "open") {
    return (
      <div className="resolved">
        <p>
          <b>{item.status === "actioned" ? "Actioned" : "Dismissed"}</b> by {item.resolvedBy} on {dateTime(item.resolvedAt!)}.
        </p>
        {item.note && <p className="muted">“{item.note}”</p>}
        <button type="button" className="btn btn-line btn-small" onClick={() => actions.reopen(item.id).catch(() => {})}>
          Reopen
        </button>
      </div>
    );
  }

  const resolve = (outcome: "actioned" | "dismissed") => {
    if (note.trim().length < 5) {
      setError("Write a short note: it goes in the audit trail.");
      return;
    }
    setBusy(true);
    actions
      .resolve(item.id, outcome, note.trim(), outcome === "actioned" && suspend && target && !target.suspended ? target.id : undefined)
      .catch((e) => { setError(e.message); setBusy(false); });
  };

  return (
    <form className="resolve" onSubmit={(e) => { e.preventDefault(); resolve("actioned"); }}>
      <label htmlFor="note" className="label">Note for the audit trail</label>
      <textarea
        id="note"
        rows={3}
        value={note}
        onChange={(e) => { setNote(e.target.value); setError(""); }}
        placeholder="What you checked and what you did"
        aria-describedby={error ? "note-error" : undefined}
      />
      {error && <p id="note-error" className="error">{error}</p>}
      {target && (
        <label className="check">
          <input
            type="checkbox"
            checked={suspend || target.suspended}
            disabled={target.suspended}
            onChange={(e) => setSuspend(e.target.checked)}
          />
          {target.suspended ? `${target.name} is already suspended` : `Also suspend ${target.name}`}
        </label>
      )}
      <div className="actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>Action</button>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => resolve("dismissed")}>Dismiss</button>
      </div>
    </form>
  );
}
