import { ago, dateTime, queueTitle, sla, SLA_HOURS, SUBJECT, subjectUserId, label } from "../format";
import { Link, useQueryState } from "../router";
import { useStore } from "../store";
import type { QueueItem, Resolution } from "../types";
import { QueueActions } from "../actions";
import { Empty, PageHead, Person, Pill, RowLink, StatusPill, Tabs, usePaged } from "../ui";

type Kind = "all" | "report" | "flag";

export function SlaPill({ item }: { item: QueueItem }) {
  const s = sla(item);
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

export function Queue() {
  const { state } = useStore();
  const [status, setStatus] = useQueryState<Resolution>("status", "open");
  const [kind, setKind] = useQueryState<Kind>("kind", "all");

  const count = (s: Resolution) => state.queue.filter((q) => q.status === s).length;
  const rows = state.queue
    .filter((q) => q.status === status && (kind === "all" || q.kind === kind))
    .sort((a, b) =>
      status === "open"
        ? a.createdAt.localeCompare(b.createdAt) // oldest first: that is the promise
        : (b.resolvedAt ?? "").localeCompare(a.resolvedAt ?? ""),
    );
  const { rows: page, pager } = usePaged(rows, `${status}-${kind}`);

  return (
    <div className="page">
      <PageHead
        title="Moderation queue"
        lead={`Reports from people and flags from the classifier. Every report gets an answer within ${SLA_HOURS} hours.`}
      />
      <div className="toolbar">
        <Tabs
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { id: "open", label: "Open", count: count("open") },
            { id: "actioned", label: "Actioned", count: count("actioned") },
            { id: "dismissed", label: "Dismissed", count: count("dismissed") },
          ]}
        />
        <div className="chips" role="group" aria-label="Source">
          {(["all", "report", "flag"] as const).map((k) => (
            <button key={k} type="button" className={`chip${kind === k ? " on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "all" ? "Everything" : k === "report" ? "Reports" : "Flags"}
            </button>
          ))}
        </div>
      </div>

      <div className="card table-card fill">
        {rows.length === 0 ? (
          <Empty>Nothing here.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Source</th>
                  <th scope="col">About</th>
                  <th scope="col">Received</th>
                  {status === "open" ? <th scope="col">Response due</th> : <><th scope="col">Closed by</th><th scope="col">Status</th></>}
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {page.map((q) => (
                  <RowLink key={q.id} to={`/queue/${q.id}`}>
                    <th scope="row">
                      <Link to={`/queue/${q.id}`} className="row-title">{queueTitle(q)}</Link>
                      <span className="muted small block">{q.id}</span>
                    </th>
                    <td>{q.kind === "report" ? "Report" : `Flag · ${label(SUBJECT, q.subjectType)}`}</td>
                    <td><Person id={subjectUserId(q)} /></td>
                    <td className="nowrap" title={dateTime(q.createdAt)}>{ago(q.createdAt)}</td>
                    {q.status === "open" ? (
                      <td><SlaPill item={q} /></td>
                    ) : (
                      <>
                        <td className="nowrap">{q.resolvedBy}<span className="muted small block">{q.resolvedAt && ago(q.resolvedAt)}</span></td>
                        <td><StatusPill status={q.status} /></td>
                      </>
                    )}
                    <td className="actions-cell"><QueueActions item={q} /></td>
                  </RowLink>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pager}
      </div>
    </div>
  );
}
