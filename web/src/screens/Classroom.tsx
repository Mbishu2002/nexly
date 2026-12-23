import { useEffect, useRef, useState } from "react";
import { LiveStage } from "../components/LiveStage";
import { Avatar, Icon, Loader, type IconName } from "../components/ui";
import { api, type ClassroomJoin, type SessionNote } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { back, navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

function mmss(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* The live lesson on a dark surface: video, the shared board with the
 * phonetic guide, reactions, notes, and the call controls. */
export default function Classroom({ params }: ScreenProps) {
  const { id } = params;
  const { t, locale } = useI18n();
  const w = useWebT();
  const query = useQuery((o) => api.getClassroomSession(id, o), [id]);

  // Credentials are issued from 10 minutes before the start, to participants
  // only; otherwise the backend's reason is shown.
  const [join, setJoin] = useState<ClassroomJoin | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setJoinError(null);
    api
      .joinClassroom(id, { locale })
      .then((j) => !cancelled && setJoin(j))
      .catch((e: unknown) => !cancelled && setJoinError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
    // Credentials do not depend on the UI language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const [elapsed, setElapsed] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);
  const [savedNotes, setSavedNotes] = useState<SessionNote[] | null>(null);
  const [noteError, setNoteError] = useState(false);
  const [boardOpen, setBoardOpen] = useState(true);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [draft, setDraft] = useState("");
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const session = query.data;

  useEffect(() => {
    if (session && elapsed === null) setElapsed(session.elapsedSeconds);
  }, [session, elapsed]);
  useEffect(() => {
    if (elapsed === null || !session) return;
    const timer = setInterval(() => setElapsed((e) => (e === null ? e : Math.min(session.lengthSeconds, e + 1))), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed === null, session?.lengthSeconds]);
  useEffect(() => () => {
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
  }, []);

  const react = (emoji: string) => {
    setReaction(emoji);
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(() => setReaction(null), 1800);
  };

  return (
    <div className="stage-page">
      <Loader query={query}>
        {(data) => {
          const notes = savedNotes ?? data.notes;
          const word = activeWord ?? data.phoneticGuide.target;
          const send = async (e: React.FormEvent) => {
            e.preventDefault();
            const text = draft.trim();
            if (!text) return;
            setDraft("");
            setNoteError(false);
            try {
              const next = await api.addClassroomNote({ sessionId: data.id, text }, { locale });
              setSavedNotes(next.notes);
            } catch {
              setDraft(text);
              setNoteError(true);
            }
          };

          return (
            <>
              <header className="class-bar">
                <button type="button" className="icon-btn on-dark" onClick={() => back("/lessons")} aria-label={t("common", "back")}>
                  <Icon name="arrow-back" />
                </button>
                <h1 className="t-heading grow">{t("classroom", "title")}</h1>
                <span className="t-micro" aria-label={w("elapsed")}>
                  {mmss(elapsed ?? data.elapsedSeconds)} / {mmss(data.lengthSeconds)}
                </span>
                <span className="row t-caption" style={{ color: "var(--tertiary-fixed-dim)", gap: 4 }}>
                  <Icon name="signal-cellular-alt" size={14} />
                  {data.latency}
                </span>
              </header>

              <div className="class-body">
                <div className="class-main">
                  {join ? (
                    <LiveStage
                      join={join}
                      micOn={micOn}
                      camOn={camOn}
                      facing={facing}
                      remoteName={data.teacher}
                      selfName={t("classroom", "you")}
                      onError={setJoinError}
                    >
                      {reaction ? <div className="reaction-float t-display">{reaction}</div> : null}
                    </LiveStage>
                  ) : (
                    <div className="stage">
                      <div className="stage-waiting">
                        <Avatar name={data.teacher} size={64} />
                        <span className="t-label center" style={{ padding: "0 24px" }} role="status">
                          {joinError ?? t("classroom", "connecting")}
                        </span>
                      </div>
                      {reaction ? <div className="reaction-float t-display">{reaction}</div> : null}
                    </div>
                  )}
                  {join && joinError ? <p className="t-micro" style={{ color: "var(--error-container)" }} role="alert">{joinError}</p> : null}

                  <div className="reactions">
                    {["👏", "❤️", "✅"].map((e) => (
                      <button key={e} type="button" className="reaction-btn" onClick={() => react(e)} aria-label={e}>
                        {e}
                      </button>
                    ))}
                    <button type="button" className={`raise${handRaised ? " on" : ""}`} aria-pressed={handRaised} onClick={() => setHandRaised((v) => !v)}>
                      <Icon name="front-hand" size={17} />
                      {handRaised ? t("classroom", "raised") : t("classroom", "raise")}
                    </button>
                  </div>
                </div>

                <div className="class-side">
                  {boardOpen ? (
                    <section className="board">
                      <div className="row">
                        <Icon name="draw" size={16} color="var(--on-surface-variant)" />
                        <span className="t-micro grow">{data.boardTitle}</span>
                        <span className="chip chip-primary">
                          <Icon name="volume-up" size={12} />
                          {t("classroom", "phonetics")}
                        </span>
                      </div>
                      <div className="stack gap-sm">
                        {data.vocab.map((v) => {
                          const on = word === v.word;
                          return (
                            <button key={v.word} type="button" className={`vocab${on ? " on" : ""}`} aria-pressed={on} onClick={() => setActiveWord(v.word)}>
                              <span className="t-subheading">{v.word}</span>
                              <span className="t-caption muted grow">({v.gloss})</span>
                              <Icon name="volume-up" size={16} color={on ? "var(--primary)" : "var(--on-surface-variant)"} />
                            </button>
                          );
                        })}
                      </div>
                      {word === data.phoneticGuide.target ? (
                        <div className="guide">
                          <span className="t-micro">{t("classroom", "guideTitle")}</span>
                          <span className="t-subheading">{data.phoneticGuide.ipa}</span>
                          <span className="t-caption">{data.phoneticGuide.hint}</span>
                        </div>
                      ) : null}
                    </section>
                  ) : null}

                  <section className="board">
                    <div className="row">
                      <Icon name="sticky-note-2" size={16} color="var(--on-surface-variant)" />
                      <span className="t-micro grow">{t("classroom", "notesTitle")}</span>
                      <span className="t-caption c-tertiary">{t("classroom", "autosaved")}</span>
                    </div>
                    {notes.map((n, i) => (
                      <div key={i} className="row-top">
                        <Avatar name={n.from === "me" ? data.student : data.teacher} size={28} />
                        <span className="grow">
                          <span className="t-micro muted block">{n.author}</span>
                          <span className="t-caption">{n.text}</span>
                        </span>
                      </div>
                    ))}
                    <form className="composer" onSubmit={send}>
                      <label className="grow">
                        <span className="sr">{t("classroom", "notePlaceholder")}</span>
                        <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("classroom", "notePlaceholder")} />
                      </label>
                      <button type="submit" className="send" disabled={!draft.trim()} aria-label={w("send")}>
                        <Icon name="send" size={17} />
                      </button>
                    </form>
                    {noteError ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
                  </section>
                </div>
              </div>

              <nav className="controls" aria-label={t("classroom", "title")}>
                <Control icon={micOn ? "mic" : "mic-off"} active={micOn} label={w("microphone")} onClick={() => setMicOn((v) => !v)} />
                <Control icon={camOn ? "videocam" : "videocam-off"} active={camOn} label={w("camera")} onClick={() => setCamOn((v) => !v)} />
                <Control icon="border-color" active={boardOpen} label={data.boardTitle} onClick={() => setBoardOpen((v) => !v)} />
                <Control icon="cameraswitch" active={facing === "environment"} label={w("switchCamera")} onClick={() => camOn && setFacing((f) => (f === "user" ? "environment" : "user"))} />
                <button type="button" className="end-call" onClick={() => navigate(`/review/${data.id}`, { replace: true })} aria-label="End">
                  <Icon name="call-end" size={22} />
                </button>
              </nav>
            </>
          );
        }}
      </Loader>
    </div>
  );
}

function Control({ icon, active, label, onClick }: { icon: IconName; active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`control${active ? "" : " off"}`} aria-pressed={active} aria-label={label} onClick={onClick}>
      <Icon name={icon} size={21} />
    </button>
  );
}
