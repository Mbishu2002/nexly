import { Fragment, useEffect, useRef, useState } from "react";
import { dayLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { MoreMenu, type MenuItem } from "../components/MoreMenu";
import { MessagesSplit } from "../components/ThreadList";
import { AppBar, Avatar, Button, ConfirmDialog, Empty, Icon, Loader, type IconName } from "../components/ui";
import { api, type Thread } from "../lib/api";
import { ATTACHMENT_TYPES, openAsset, pickFile, uploadFile } from "../lib/files";
import { useMutation, useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";

/* A conversation. Phones: full height with the composer pinned at the
 * bottom. Large screens: the right pane beside the conversation list. */
export default function Chat({ params }: ScreenProps) {
  const wide = useWide();
  if (wide) {
    return (
      <MessagesSplit activeId={params.id}>
        <Conversation key={params.id} id={params.id} embedded />
      </MessagesSplit>
    );
  }
  return <Conversation key={params.id} id={params.id} />;
}

function Conversation({ id, embedded = false }: { id: string; embedded?: boolean }) {
  const { t } = useI18n();
  const query = useQuery((o) => api.getThread(id, o), [id]);
  // After sending, the server's answer is newer than what was first loaded.
  const [latest, setLatest] = useState<Thread | null>(null);
  const refresh = () => {
    setLatest(null);
    query.refetch();
  };

  return (
    <div className={embedded ? "chat-pane" : "screen screen-narrow chat-page"}>
      <Loader query={query} skeleton="chat" page bar={embedded ? undefined : <AppBar title={t("messages", "title")} fallback="/messages" />}>
        {(data) => {
          const thread = latest ?? data;
          if (!thread) {
            return (
              <>
                {embedded ? null : <AppBar title="" fallback="/messages" />}
                <Empty icon="forum">{t("messages", "empty")}</Empty>
              </>
            );
          }
          return (
            <>
              <Head thread={thread} embedded={embedded} onChange={refresh} />
              <Log thread={thread} />
              <Composer thread={thread} onSent={setLatest} onChange={refresh} />
            </>
          );
        }}
      </Loader>
    </div>
  );
}

function Head({ thread, embedded, onChange }: { thread: Thread; embedded: boolean; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const [asking, setAsking] = useState(false);
  const block = useMutation(async (id: string) => {
    await api.blockFromThread(id);
    return true;
  });
  const person = thread.asTeacher ? `/student/${thread.studentId}` : `/teacher/${thread.teacherId}`;
  const items: MenuItem[] = [
    { icon: "person-outline", label: t("messages", thread.asTeacher ? "viewLearner" : "viewTeacher"), to: person },
    ...(thread.asTeacher || thread.blocked ? [] : [{ icon: "event", label: t("messages", "book"), to: `/book/${thread.teacherId}` }]),
    { icon: "flag", label: t("messages", "report"), to: `/report/chat/${thread.id}` },
    ...(thread.blockedByMe ? [] : [{ icon: "block", label: t("messages", "block"), danger: true, onClick: () => setAsking(true) }]),
  ];
  const inner = (
    <>
      <Link to={person} className="row gap-md grow plain-link">
        <Avatar name={thread.name} uri={thread.avatar} size={36} />
        <span className="t-subheading clamp1">{thread.name}</span>
      </Link>
      <MoreMenu label={t("common", "more")} items={items} />
    </>
  );
  return (
    <>
      {embedded ? <header className="appbar chat-head">{inner}</header> : <AppBar fallback="/messages">{inner}</AppBar>}
      <ConfirmDialog
        open={asking}
        title={fill(t("messages", "blockTitle"), { name: thread.name })}
        body={t("messages", "blockBody")}
        confirm={t("messages", "block")}
        keep={t("common", "cancel")}
        busy={block.pending}
        error={block.error ? errorText(block.error, locale) : null}
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          if (!(await block.run(thread.id))) return;
          setAsking(false);
          onChange();
        }}
      />
    </>
  );
}

function Log({ thread }: { thread: Thread }) {
  const { t, locale } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  // Keep the newest message in view, without moving the page on a wide screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
    else el.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [thread.messages.length]);

  return (
    <div className="thread" ref={box} role="log" aria-live="polite">
      {thread.messages.length === 0 ? <p className="t-label muted center">{t("messages", "emptyThread")}</p> : null}
      {thread.messages.map((m, i) => {
        const me = m.from === "me";
        return (
          <Fragment key={i}>
            {m.day !== thread.messages[i - 1]?.day ? <p className="t-label muted center">{dayLabel(m.day, locale)}</p> : null}
            <div className={`bubble-row${me ? " me" : ""}`}>
              <div className={`bubble ${me ? "me" : "them"}`}>
                {m.attachment ? (
                  <button type="button" className="file" onClick={() => openAsset(m.attachment!.assetId).catch(() => {})}>
                    <Icon name={fileIcon(m.attachment.contentType)} size={18} />
                    <span className="clamp1">{m.attachment.name}</span>
                  </button>
                ) : null}
                {m.text ? <span className="t-body">{m.text}</span> : null}
                <span className="time num">{m.clock}</span>
              </div>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

function Composer({ thread, onSent, onChange }: { thread: Thread; onSent: (t: Thread) => void; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const w = useWebT();
  const [draft, setDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unblock = useMutation(async (id: string) => {
    await api.unblock(id);
    return true;
  });

  if (thread.blocked) {
    return (
      <div className="footer-bar">
        <div className="footer-inner">
          <div className="row between">
            <p className="t-label muted">{thread.blockedByMe ? fill(t("messages", "blockedByMe"), { name: thread.name }) : t("messages", "blockedOther")}</p>
            {thread.blockedByMe ? (
              <Button
                variant="link"
                busy={unblock.pending}
                label={t("blocked", "unblock")}
                onClick={async () => {
                  if (await unblock.run(thread.personId)) onChange();
                }}
              />
            ) : null}
          </div>
          {unblock.error ? <p className="error-text">{errorText(unblock.error, locale)}</p> : null}
        </div>
      </div>
    );
  }

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    try {
      onSent(await api.sendMessage(thread.id, text, { locale }));
    } catch (e) {
      setDraft(text);
      setError(errorText(e, locale));
    }
  };

  const attach = async () => {
    setError(null);
    const file = await pickFile(ATTACHMENT_TYPES);
    if (!file) return;
    const text = draft.trim();
    setUploading(true);
    try {
      const asset = await uploadFile("message_attachment", file);
      onSent(await api.sendMessage(thread.id, text, { locale }, { assetId: asset.id, name: file.name }));
      setDraft("");
    } catch {
      setError(t("messages", "attachError"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="footer-bar">
      <div className="footer-inner">
        {error || uploading ? (
          <p className={error ? "error-text" : "t-label muted"} role={error ? "alert" : "status"}>
            {error ?? t("messages", "uploading")}
          </p>
        ) : null}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <button type="button" className="icon-btn muted" disabled={uploading} onClick={attach} aria-label={t("messages", "attach")}>
            {uploading ? <span className="spinner spinner-sm" /> : <Icon name="attach-file" size={22} />}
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
  );
}

function fileIcon(contentType: string): IconName {
  if (contentType === "application/pdf") return "picture-as-pdf";
  if (contentType.startsWith("image/")) return "image";
  if (contentType.startsWith("audio/")) return "headphones";
  return "insert-drive-file";
}
