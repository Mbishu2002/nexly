import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@shared/errors";
import { LiveStage, type Signal } from "../components/LiveStage";
import { Avatar, Button, ConfirmDialog, Icon, Loader, type IconName } from "../components/ui";
import { api, type ClassroomJoin, type ClassroomSession, type SessionNote } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";

const REACTIONS = ["👏", "❤️", "👍"];

function mmss(total: number) {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export default function Classroom({ params }: ScreenProps) {
  const { id } = params;
  const query = useQuery((o) => api.getClassroomSession(id, o), [id]);
  return (
    <div className="stage-page">
      <Loader query={query} skeleton="detail" page bar={<Bar />}>
        {(session) => <Room key={session.id} session={session} />}
      </Loader>
    </div>
  );
}

function Bar({ children }: { children?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <header className="class-bar">
      {children ?? (
        <button type="button" className="icon-btn on-dark" onClick={() => back("/lessons")} aria-label={t("common", "back")}>
          <Icon name="arrow-back" />
        </button>
      )}
    </header>
  );
}

/* The live lesson: the others on the stage, the words and notes beside it. */
function Room({ session }: { session: ClassroomSession }) {
  const { t, locale } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const teaching = session.role === "teacher";

  // Credentials are issued from 10 minutes before the start, to participants
  // only; otherwise the backend's reason is shown.
  const [join, setJoin] = useState<ClassroomJoin | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [problem, setProblem] = useState<"device" | "connection" | null>(null);
  const connect = useCallback(async () => {
    setJoinError(null);
    setProblem(null);
    try {
      setJoin(await api.joinClassroom(session.id, { locale }));
    } catch (e) {
      setJoinError(errorText(e, locale));
    }
    // Credentials do not depend on the UI language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);
  useEffect(() => void connect(), [connect]);

  const [elapsed, setElapsed] = useState(session.elapsedSeconds - session.startsInSeconds);
  useEffect(() => {
    const timer = setInterval(() => setElapsed((e) => Math.min(session.lengthSeconds, e + 1)), 1000);
    return () => clearInterval(timer);
  }, [session.lengthSeconds]);

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [handUp, setHandUp] = useState(false);
  const [side, setSide] = useState(true);
  const [reacting, setReacting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const sender = useRef<((s: Signal) => void) | null>(null);
  const [floating, setFloating] = useState<{ emoji: string; n: number } | null>(null);
  const float = useCallback((emoji: string) => setFloating((f) => ({ emoji, n: (f?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!floating) return;
    const timer = setTimeout(() => setFloating(null), 1800);
    return () => clearTimeout(timer);
  }, [floating]);
  const reaction = floating ? (
    <span key={floating.n} className="reaction-float" aria-hidden="true">
      {floating.emoji}
    </span>
  ) : null;

  const other = teaching ? session.student : session.teacher;
  // A lesson seen to its end is ready for a review.
  const after = teaching ? "/schedule" : elapsed >= session.lengthSeconds ? `/review/${session.id}` : `/lesson/${session.id}`;

  return (
    <>
      <Bar>
        <h1 className="t-subheading grow clamp1">{session.boardTitle || other}</h1>
        <span className="t-label num" aria-label={w("elapsed")}>
          {mmss(Math.max(0, elapsed))} / {mmss(session.lengthSeconds)}
        </span>
      </Bar>

      <div className={`class-body${side ? "" : " solo"}`}>
        <div className="class-main">
          {join ? (
            <LiveStage
              join={join}
              micOn={micOn}
              camOn={camOn}
              handUp={handUp}
              facing={facing}
              waitingFor={other}
              selfName={t("classroom", "you")}
              sender={sender}
              onReaction={float}
              onError={setProblem}
            >
              {reaction}
            </LiveStage>
          ) : (
            <div className="stage">
              <div className="stage-waiting">
                <Avatar name={other} size={88} />
                <p className="t-body measure" role="status">
                  {joinError ?? t("classroom", "connecting")}
                </p>
                {joinError ? <Button variant="link" className="on-dark" label={t("common", "retry")} onClick={connect} /> : null}
              </div>
            </div>
          )}
          {problem ? (
            <p className="t-label class-problem" role="alert">
              <Icon name="error-outline" size={20} />
              {t("classroom", problem === "device" ? "deviceError" : "connectionError")}
            </p>
          ) : null}
        </div>
        {side ? <Side session={session} /> : null}
      </div>

      <nav className="controls" aria-label={t("classroom", "title")}>
        {reacting ? (
          <div className="reactions" role="group" aria-label={t("classroom", "react")}>
            {REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                className="reaction-btn"
                onClick={() => {
                  float(e);
                  sender.current?.({ type: "reaction", emoji: e });
                  setReacting(false);
                }}
              >
                {e}
              </button>
            ))}
          </div>
        ) : null}
        <Control icon={micOn ? "mic" : "mic-off"} off={!micOn} pressed={micOn} label={w("microphone")} onClick={() => setMicOn((v) => !v)} />
        <Control icon={camOn ? "videocam" : "videocam-off"} off={!camOn} pressed={camOn} label={w("camera")} onClick={() => setCamOn((v) => !v)} />
        {wide ? null : <Control icon="cameraswitch" label={w("switchCamera")} disabled={!camOn} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} />}
        <Control
          icon="front-hand"
          lit={handUp}
          pressed={handUp}
          disabled={!join}
          label={t("classroom", handUp ? "raised" : "raise")}
          onClick={() => {
            setHandUp(!handUp);
            sender.current?.({ type: "hand", up: !handUp });
          }}
        />
        <Control icon="add-reaction" disabled={!join} pressed={reacting} label={t("classroom", "react")} onClick={() => setReacting((v) => !v)} />
        <Control icon="notes" lit={side} pressed={side} label={t("classroom", "notesTitle")} onClick={() => setSide((v) => !v)} />
        <button type="button" className="end-call" onClick={() => setLeaving(true)} aria-label={t("classroom", "leave")}>
          <Icon name="call-end" size={24} />
        </button>
      </nav>

      <ConfirmDialog
        open={leaving}
        title={t("classroom", "leaveTitle")}
        body={t("classroom", "leaveBody")}
        confirm={t("classroom", "leave")}
        keep={t("classroom", "stay")}
        onClose={() => setLeaving(false)}
        onConfirm={() => navigate(after, { replace: true })}
      />
    </>
  );
}

/** The lesson's words, how to say the main one, and everyone's notes. */
function Side({ session }: { session: ClassroomSession }) {
  const { t, locale } = useI18n();
  const w = useWebT();
  const [notes, setNotes] = useState<SessionNote[]>(session.notes);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guide = session.phoneticGuide;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    try {
      setNotes((await api.addClassroomNote({ sessionId: session.id, text }, { locale })).notes);
    } catch (err) {
      setDraft(text);
      setError(errorText(err, locale));
    }
  };

  return (
    <aside className="class-side">
      {session.vocab.length ? (
        <section>
          <h2 className="t-subheading mb-sm">{t("classroom", "words")}</h2>
          <dl className="words">
            {session.vocab.map((v) => (
              <div key={v.word}>
                <dt className="t-body semibold">{v.word}</dt>
                <dd className="t-body">{v.gloss}</dd>
                {v.word === guide.target && guide.ipa ? (
                  <dd className="t-label words-guide">
                    [{guide.ipa}] {guide.hint}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <section className="class-notes">
        <h2 className="t-subheading mb-sm">{t("classroom", "notesTitle")}</h2>
        <div className="class-notes-list">
          {notes.length === 0 ? <p className="t-label dim-text">{t("classroom", "noNotes")}</p> : null}
          {notes.map((n, i) => (
            <div key={i}>
              <p className="t-label dim-text">{n.author}</p>
              <p className="t-body">{n.text}</p>
            </div>
          ))}
        </div>
        {error ? (
          <p className="t-label class-problem" role="alert">
            {error}
          </p>
        ) : null}
        <form className="composer" onSubmit={send}>
          <label className="grow">
            <span className="sr">{t("classroom", "notePlaceholder")}</span>
            <input className="input" maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("classroom", "notePlaceholder")} />
          </label>
          <button type="submit" className="send" disabled={!draft.trim()} aria-label={w("send")}>
            <Icon name="send" size={18} />
          </button>
        </form>
      </section>
    </aside>
  );
}

function Control({
  icon,
  label,
  onClick,
  off,
  lit,
  pressed,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  /** Turned off: shown inverted, with the slashed icon. */
  off?: boolean;
  lit?: boolean;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={`control${off ? " off" : ""}${lit ? " lit" : ""}`} aria-pressed={pressed} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={24} />
    </button>
  );
}
