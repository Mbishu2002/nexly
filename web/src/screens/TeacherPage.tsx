import { useEffect, useState } from "react";
import { longDate, shortDate } from "@shared/dates";
import { AppBar, Avatar, Button, Empty, ErrorNote, Icon, Loader, Section } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useOpenChat } from "../lib/chat";
import { fmtRating } from "../lib/format";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";

/* A teacher's public page: anyone can open it, signed in or not. */
export default function TeacherPage({ params }: ScreenProps) {
  const { id } = params;
  const { t, fill, locale } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const signedIn = useAuth().status === "signedIn";
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const reviewsQuery = useQuery((o) => api.listReviews(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const favorites = useQuery(() => (signedIn ? api.listFavorites() : Promise.resolve([])), [signedIn]);
  const chat = useOpenChat();
  const [allReviews, setAllReviews] = useState(false);

  // Optimistic: the heart flips at once and flips back if the save fails.
  const [favorite, setFavorite] = useState(false);
  useEffect(() => {
    if (favorites.data) setFavorite(favorites.data.includes(id));
  }, [favorites.data, id]);
  const toggleFavorite = async () => {
    const next = !favorite;
    setFavorite(next);
    try {
      await (next ? api.saveFavorite(id) : api.removeFavorite(id));
    } catch {
      setFavorite(!next);
    }
  };

  // The next three real openings; each opens booking with that time chosen.
  const slots = (daysQuery.data ?? []).flatMap((d) => d.slots.map((s) => ({ date: d.date, slot: s }))).slice(0, 3);

  return (
    <div className="screen">
      <Loader query={teacherQuery} skeleton="detail" page bar={<AppBar title="" fallback="/discover" />}>
        {(teacher) => {
          if (!teacher) {
            return (
              <>
                <AppBar title="" fallback="/discover" />
                <Empty icon="person-off">{t("teacher", "notFound")}</Empty>
              </>
            );
          }
          const times = (
            <Section
              title={t("teacher", "nextTimes")}
              action={slots.length ? <Button variant="link" label={t("teacher", "allTimes")} to={`/book/${id}`} /> : undefined}
            >
              {daysQuery.data && !slots.length ? <p className="t-label muted">{t("booking", "noSlots")}</p> : null}
              {slots.map((s) => (
                <Link key={s.date + s.slot} to={`/book/${id}?date=${s.date}&slot=${s.slot}`} className="time-row">
                  <span className="t-body">{shortDate(s.date, locale)}</span>
                  <strong className="t-body bold num">{s.slot}</strong>
                </Link>
              ))}
            </Section>
          );
          return (
            <>
              <AppBar
                fallback="/discover"
                title=""
                trailing={
                  signedIn ? (
                    <button type="button" className="icon-btn" onClick={toggleFavorite} aria-pressed={favorite} aria-label={t("teacher", favorite ? "unsave" : "save")}>
                      <Icon name={favorite ? "favorite" : "favorite-border"} color={favorite ? "var(--error)" : "var(--on-surface-variant)"} />
                    </button>
                  ) : null
                }
              />
              <div className="content">
                <div className="split">
                  <div className="sections">
                    <header className="profile-head">
                      <Avatar name={teacher.name} uri={teacher.avatar} size={wide ? 112 : 80} />
                      <div className="stack-sm gap-xs grow">
                        <h1 className="t-title">
                          {teacher.name.split(" ").slice(0, -1).join(" ")}{" "}
                          <span className="nowrap">
                            {teacher.name.split(" ").pop()} <Icon name="verified" size={20} color="var(--primary)" label={w("verified")} />
                          </span>
                        </h1>
                        <p className="t-body">{teacher.headline}</p>
                        <p className="t-label muted">
                          {[teacher.city, teacher.credential].filter(Boolean).join(" · ")}
                        </p>
                        {teacher.reviews ? (
                          <p className="t-label">
                            <Icon name="star" size={15} color="var(--secondary-container)" /> <strong>{fmtRating(teacher.rating)}</strong>{" "}
                            <span className="muted">({teacher.reviews})</span>
                          </p>
                        ) : null}
                      </div>
                    </header>

                    {teacher.introVideo ? (
                      <div className="media-frame">
                        <video src={teacher.introVideo} controls preload="metadata" aria-label={t("teacher", "videoTitle")} />
                      </div>
                    ) : null}

                    {wide ? null : times}

                    {teacher.skills.length ? (
                      <Section title={t("teacher", "languagesTaught")}>
                        <ul className="two-col plain-list">
                          {teacher.skills.map((sk) => (
                            <li key={sk.label} className="t-body">
                              {sk.label} <span className="muted">· {sk.level}</span>
                            </li>
                          ))}
                        </ul>
                        {teacher.tags.length ? <p className="t-label muted mt-sm">{teacher.tags.join(" · ")}</p> : null}
                      </Section>
                    ) : null}

                    <Section title={t("teacher", "reviewsTitle")}>
                      <Loader query={reviewsQuery}>
                        {(reviews) => (
                          <div className="reviews">
                            {reviews.length === 0 ? <p className="t-label muted">{t("teacher", "noReviews")}</p> : null}
                            {(allReviews ? reviews : reviews.slice(0, 2)).map((r) => (
                              <article key={r.id} className="stack-sm">
                                <div className="row gap-sm">
                                  <span className="t-subheading clamp1">{r.name}</span>
                                  <Stars value={r.rating} />
                                  <span className="t-label muted push nowrap">{longDate(r.when, locale)}</span>
                                </div>
                                <p className="t-body measure">{r.text}</p>
                              </article>
                            ))}
                            {reviews.length > 2 && !allReviews ? (
                              <div>
                                <Button variant="link" label={fill(t("teacher", "allReviews"), { n: reviews.length })} onClick={() => setAllReviews(true)} />
                              </div>
                            ) : null}
                          </div>
                        )}
                      </Loader>
                    </Section>
                  </div>

                  {wide ? (
                    <aside className="aside-sticky">
                      {times}
                      <div className="row gap-lg">
                        <Button label={t("teacher", "bookCta")} to={`/book/${id}`} />
                        <Button variant="link" busy={chat.busy} label={t("common", "message")} onClick={() => chat.open(id)} />
                      </div>
                      {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
                      <p className="t-label muted">{t("teacher", "oneCredit")}</p>
                    </aside>
                  ) : null}
                </div>
              </div>
              {wide ? null : (
                <div className="footer-bar">
                  <div className="footer-inner">
                    {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
                    <div className="row gap-md">
                      <Button full label={t("teacher", "bookCta")} to={`/book/${id}`} />
                      <button type="button" className="icon-btn icon-btn-lg" disabled={chat.busy} onClick={() => chat.open(id)} aria-label={t("common", "message")}>
                        <Icon name="chat-bubble-outline" color="var(--primary)" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        }}
      </Loader>
    </div>
  );
}

/** Five stars, filled to the rating. */
function Stars({ value }: { value: number }) {
  return (
    <span className="row gap-2xs" role="img" aria-label={`${fmtRating(value)}/5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Icon key={i} name={i < Math.round(value) ? "star" : "star-border"} size={15} color="var(--secondary-container)" />
      ))}
    </span>
  );
}
