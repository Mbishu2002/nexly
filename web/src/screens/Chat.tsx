import { useEffect, useRef, useState } from "react";
import { AppBar, Avatar, Empty, Icon, Loader, type IconName } from "../components/ui";
import { api, type Thread } from "../lib/api";
import { ATTACHMENT_TYPES, openAsset, pickFile, uploadFile } from "../lib/files";
import { MessagesSplit } from "../components/ThreadList";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

/* A conversation. Phones: full height with the composer pinned at the
 * bottom. Large screens: the right pane beside the conversation list. */
export default function Chat({ params }: ScreenProps) {
  const wide = useWide();
  if (wide) {
    return (
      <MessagesSplit activeId={params.id}>
        <Conversation id={params.id} embedded />
      </MessagesSplit>
    );
  }
  return <Conversation id={params.id} />;
}

function Conversation({ id, embedded = false }: { id: string; embedded?: boolean }) {
  const { t, locale } = useI18n();
  const w = useWebT();
  const query = useQuery((o) => api.getThread(id, o), [id]);
  const [override, setOverride] = useState<Thread | null>(null);
  const [draft, setDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const thread = override ?? query.data ?? null;

  // The split view keeps this mounted while the user moves between threads.
  useEffect(() => {
    setOverride(null);
    setDraft("");
    setSendError(null);
  }, [id]);

  // Keep the newest message in view.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread?.messages.length]);

  // The camera opens the next lesson with this teacher, or booking.
  const openLesson = async (teacherId: string) => {
    const upcoming = await api.listUpcomingLessons({ locale }).catch(() => []);
    const next = upcoming.find((l) => l.teacherId === teacherId);
    navigate(next ? `/lesson/${next.id}` : `/book/${teacherId}`);
  };

  const send = async (th: Thread) => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setSendError(null);
    try {
      setOverride(await api.sendMessage(th.id, text, { locale }));
    } catch (e) {
      setDraft(text);
      setSendError(e instanceof Error ? e.message : String(e));
    }
  };

  const attach = async (th: Thread) => {
    setSendError(null);
    const file = await pickFile(ATTACHMENT_TYPES);
    if (!file) return;
    setUploading(true);
    try {
      const asset = await uploadFile("message_attachment", file);
      const text = draft.trim();
      setDraft("");
      setOverride(await api.sendMessage(th.id, text, { locale }, { assetId: asset.id, name: file.name }));
    } catch {
      setSendError(t("messages", "attachError"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={embedded ? "chat-pane" : "screen screen-narrow chat-page"}>
      <Loader query={query}>
        {() =>
          !thread ? (
            <>
              <AppBar title="" fallback="/messages" />
              <Empty icon="forum">{t("messages", "empty")}</Empty>
            </>
          ) : (
            <>
              {embedded ? (
                <header className="appbar chat-head">
                <Avatar name={thread.name} uri={thread.avatar} size={34} />
                <span className="grow">
                  <span className="t-subheading clamp1 block">{thread.name}</span>
                  <span className="t-caption c-tertiary">{t("messages", "online")}</span>
                </span>
                <button type="button" className="icon-btn" onClick={() => openLesson(thread.teacherId)} aria-label={t("lessons", "join")}>
                  <Icon name="videocam" color="var(--primary)" />
                </button>
              </header>
              ) : (
                <AppBar fallback="/messages">
                <Avatar name={thread.name} uri={thread.avatar} size={34} />
                <span className="grow">
                  <span className="t-subheading clamp1 block">{thread.name}</span>
                  <span className="t-caption c-tertiary">{t("messages", "online")}</span>
                </span>
                <button type="button" className="icon-btn" onClick={() => openLesson(thread.teacherId)} aria-label={t("lessons", "join")}>
                  <Icon name="videocam" color="var(--primary)" />
                </button>
              </AppBar>
              )}

              <div className="thread" role="log" aria-live="polite">
                {thread.messages.map((m, i) => {
                  const me = m.from === "me";
                  return (
                    <div key={i} className={`bubble-row${me ? " me" : ""}`}>
                      <div className={`bubble ${me ? "me" : "them"}`}>
                        {m.attachment ? (
                          <button type="button" className="file" onClick={() => openAsset(m.attachment!.assetId).catch(() => {})}>
                            <Icon name={fileIcon(m.attachment.contentType)} size={18} />
                            <span className="clamp1">{m.attachment.name}</span>
                          </button>
                        ) : null}
                        {m.text ? <span className="t-body">{m.text}</span> : null}
                        <span className="time">{m.time}</span>
                      </div>
                    </div>
                  );
                })}
                <div ref={end} />
              </div>

              <div className="footer-bar">
                <div className="footer-inner">
                  {sendError || uploading ? (
                    <p className={sendError ? "error-text" : "t-micro muted"} role={sendError ? "alert" : "status"}>
                      {sendError ?? t("messages", "uploading")}
                    </p>
                  ) : null}
                  <form
                    className="composer"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send(thread);
                    }}
                  >
                    <button type="button" className="icon-btn muted" disabled={uploading} onClick={() => attach(thread)} aria-label={t("messages", "attach")}>
                      {uploading ? <span className="spinner spinner-sm" /> : <Icon name="attach-file" size={20} />}
                    </button>
                    <label className="grow">
                      <span className="sr">{t("messages", "placeholder")}</span>
                      <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("messages", "placeholder")} />
                    </label>
                    <button type="submit" className="send" disabled={!draft.trim()} aria-label={w("send")}>
                      <Icon name="send" size={18} />
                    </button>
                  </form>
                </div>
              </div>
            </>
          )
        }
      </Loader>
    </div>
  );
}

function fileIcon(contentType: string): IconName {
  if (contentType === "application/pdf") return "picture-as-pdf";
  if (contentType.startsWith("image/")) return "image";
  if (contentType.startsWith("audio/")) return "headphones";
  return "insert-drive-file";
}
