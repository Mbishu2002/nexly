import { ago, dateTime } from "../format";
import { Link, useQueryState } from "../router";
import { useStore } from "../store";
import type { Application } from "../types";
import { ApplicationActions } from "../actions";
import { Empty, PageHead, Person, Pill, RowLink, StatusPill, Tabs, usePaged } from "../ui";

type View = "pending" | "reviewed";

/** What is missing before an application can be approved. */
export function missing(app: Application): string[] {
  const out: string[] = [];
  if (app.introVideoSeconds === null) out.push("intro video");
  if (!app.documents.some((d) => d.kind === "id")) out.push("ID document");
  return out;
}

export function Teachers() {
  const { state } = useStore();
  const [view, setView] = useQueryState<View>("view", "pending");
  const pending = state.applications
    .filter((a) => a.status === "pending")
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const reviewed = state.applications
    .filter((a) => a.status !== "pending")
    .sort((a, b) => (b.reviewedAt ?? "").localeCompare(a.reviewedAt ?? ""));
  const rows = view === "pending" ? pending : reviewed;
  const { rows: page, pager } = usePaged(rows, view);

  return (
    <div className="page">
      <PageHead
        title="Teacher applications"
        lead="Check the ID matches the name, watch the intro video, then approve. Approved teachers appear in the app's search."
      />
      <div className="toolbar">
        <Tabs
          label="Applications"
          value={view}
          onChange={setView}
          options={[
            { id: "pending", label: "Waiting", count: pending.length },
            { id: "reviewed", label: "Reviewed", count: reviewed.length },
          ]}
        />
      </div>
      <div className="card table-card fill">
        {rows.length === 0 ? (
          <Empty>No applications here.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Applicant</th>
                  <th scope="col">Teaches</th>
                  <th scope="col">Regions</th>
                  <th scope="col">{view === "pending" ? "Applied" : "Reviewed"}</th>
                  <th scope="col">{view === "pending" ? "Ready" : "Status"}</th>
                  {view === "pending" && <th scope="col"><span className="sr">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {page.map((a) => {
                  const gaps = missing(a);
                  return (
                    <RowLink key={a.id} to={`/teachers/${a.id}`}>
                      <th scope="row">
                        <Person id={a.userId} sub={<Link to={`/teachers/${a.id}`}>{a.id}</Link>} />
                      </th>
                      <td>{a.languages.join(", ")}</td>
                      <td>{a.basins.join(", ")}</td>
                      <td className="nowrap" title={dateTime(a.submittedAt)}>
                        {view === "pending" ? ago(a.submittedAt) : `${a.reviewedBy}, ${ago(a.reviewedAt!)}`}
                      </td>
                      <td>
                        {view === "reviewed" ? <StatusPill status={a.status} />
                          : gaps.includes("intro video") ? <Pill tone="bad">No intro video</Pill>
                          : gaps.length ? <Pill tone="warn">No ID document</Pill>
                          : <Pill tone="ok">Complete</Pill>}
                      </td>
                      {view === "pending" && <td className="actions-cell"><ApplicationActions app={a} /></td>}
                    </RowLink>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pager}
      </div>
    </div>
  );
}
