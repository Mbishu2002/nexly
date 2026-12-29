import { useState } from "react";
import { ago, dateTime, queueTitle, subjectUserId } from "../format";
import { Link } from "../router";
import { MODE, useStore, useUser } from "../store";
import { DetailHead, Facts, NotFound, Person, Pill, StatusPill, Timeline, type Step } from "../ui";
import { missing } from "./Teachers";

/** Same default and limits as the server (pricing.DEFAULT_RATE_XAF, ReviewIn). */
const RATE = { start: 5000, min: 500, max: 100_000 };

const DOC_KIND = { id: "ID", diploma: "Diploma", other: "Other" } as const;

export function ApplicationDetail({ params }: { params: Record<string, string> }) {
  const { state, actions } = useStore();
  const app = state.applications.find((a) => a.id === params.id);
  const user = useUser(app?.userId);
  const [note, setNote] = useState("");
  const [rate, setRate] = useState(String(RATE.start));
  const [error, setError] = useState("");
  if (!app) return <NotFound what="application" back="/teachers" backLabel="Teacher applications" />;

  const gaps = missing(app);
  const items = state.queue.filter((q) => subjectUserId(q) === app.userId);
  const steps: Step[] = [
    { at: app.submittedAt, tone: "info", label: "Submitted" },
    ...(app.status === "pending"
      ? [{ tone: "warn" as const, label: `Waiting for review · ${ago(app.submittedAt).replace(" ago", "")}` }]
      : [{ at: app.reviewedAt, tone: app.status === "approved" ? ("ok" as const) : ("quiet" as const), label: `${app.status === "approved" ? "Approved" : "Rejected"} by ${app.reviewedBy}`, note: app.note || undefined }]),
  ];

  const review = (approve: boolean) => {
    if (!approve && note.trim().length < 5) return setError("Tell them why: the note is sent with the rejection.");
    if (approve && gaps.includes("intro video")) return setError("An approval needs an intro video.");
    const pay = Number(rate);
    if (approve && (!Number.isInteger(pay) || pay < RATE.min || pay > RATE.max)) return setError(`Pay per lesson is a whole amount between ${RATE.min} and ${RATE.max} XAF.`);
    actions.review(app.id, approve, note.trim(), approve ? pay : undefined).catch((e) => setError(e.message));
  };

  const mins = app.introVideoSeconds;

  return (
    <div className="page">
      <DetailHead
        back="/teachers"
        backLabel="Teacher applications"
        eyebrow={`Application · ${app.id}`}
        title={user?.name ?? "Deleted account"}
        status={app.status === "pending" ? <Pill tone="warn">Waiting</Pill> : <StatusPill status={app.status} />}
      />

      <div className="detail-body">
        <section className="card col-scroll" aria-label="Application">
          {app.introVideoUrl ? (
            <video className="video-real" controls preload="metadata" src={app.introVideoUrl}>
              Your browser cannot play this video.
            </video>
          ) : (
          <div className="video-box" aria-label={mins === null ? "No intro video" : "Intro video placeholder"}>
            <div className="ndop" aria-hidden="true" />
            {mins === null ? (
              <Pill tone="bad">No intro video</Pill>
            ) : (
              <span className="video-play">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                Intro video · {Math.floor(mins / 60)}:{String(mins % 60).padStart(2, "0")}
                <small>{MODE === "demo" ? "Not playable in the demo" : "No playable copy yet"}</small>
              </span>
            )}
          </div>
          )}
          {app.headline && <p className="bio"><b>{app.headline}</b></p>}
          {app.bio && (
            <>
          <h2 className="sub">In their words</h2>
          <p className="bio">{app.bio}</p>
            </>
          )}
          <Facts rows={[
            ["Applicant", <Person id={app.userId} sub={user ? `${user.email} · ${user.city}` : undefined} />],
            ["Teaches", <span className="chips">{app.languages.map((l) => <span key={l} className="chip">{l}</span>)}</span>],
            ["Regions", app.basins.join(", ")],
            ...(app.city ? [["City", app.city] as [string, string]] : []),
            ...(app.credential ? [["Experience", app.credential] as [string, string]] : []),
            ["Applied", `${dateTime(app.submittedAt)} (${ago(app.submittedAt)})`],
          ]} />
          <h2 className="sub">Documents</h2>
          <ul className="docs">
            {app.documents.map((d) => (
              <li key={d.name}>
                <span className="doc-kind">{DOC_KIND[d.kind]}</span>
                {d.name}
              </li>
            ))}
            {gaps.includes("ID document") && <li><Pill tone="bad">No ID document</Pill></li>}
          </ul>
        </section>

        <div className="col">
          <section className="card">
            <h2>Decision</h2>
            {app.status === "pending" ? (
              <form className="resolve flat" onSubmit={(e) => { e.preventDefault(); review(true); }}>
                {gaps.includes("intro video") && <p className="callout-bad">No intro video. An approval needs one: reject with a note asking for it.</p>}
                {!gaps.includes("intro video") && gaps.includes("ID document") && <p className="callout-warn">No ID document attached. Approve only if you checked their identity another way.</p>}
                <div className="field">
                  <label htmlFor="arate" className="label">Pay per full lesson (XAF)</label>
                  <input id="arate" type="number" inputMode="numeric" min={RATE.min} max={RATE.max} step={100} value={rate} onChange={(e) => { setRate(e.target.value); setError(""); }} />
                </div>
                <label htmlFor="anote" className="label">Note</label>
                <textarea id="anote" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(""); }}
                  placeholder="Required when you reject; sent to the applicant" />
                {error && <p className="error">{error}</p>}
                <div className="actions">
                  <button type="submit" className="btn btn-primary">Approve</button>
                  <button type="button" className="btn btn-line" onClick={() => review(false)}>Reject</button>
                </div>
              </form>
            ) : (
              <p className="resolved flat">
                {app.status === "approved" ? "Approved" : "Rejected"} by {app.reviewedBy} on {dateTime(app.reviewedAt!)}
                {app.note && <span className="muted"> · “{app.note}”</span>}
              </p>
            )}
          </section>
          <section className="card">
            <h2>History</h2>
            <Timeline steps={steps} />
          </section>
          <section className="card col-scroll">
            <h2>Queue items about them</h2>
            {items.length === 0 ? (
              <p className="muted">None.</p>
            ) : (
              <ul className="mini-list">
                {items.map((q) => (
                  <li key={q.id}>
                    <Link to={`/queue/${q.id}`}>{queueTitle(q)}</Link>
                    <StatusPill status={q.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
