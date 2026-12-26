import { useEffect, useState } from "react";
import { AppBar, Avatar, Button, Chip, Empty, Icon, Loader, SectionHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { back } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

export default function TeacherPage({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const reviewsQuery = useQuery((o) => api.listReviews(id, o), [id]);
  const favorites = useQuery(() => api.listFavorites(), []);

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

  return (
    <div className="screen">
      <Loader query={teacherQuery}>
        {(teacher) => {
          if (!teacher) {
            return (
              <>
                <AppBar title="" />
                <Empty icon="person-off">{t("teacher", "notFound")}</Empty>
                <div className="center">
                  <Button variant="outlined" label={t("common", "back")} onClick={() => back()} />
                </div>
              </>
            );
          }
          // One button (Book) at its natural width; Message stays a text action.
          const actions = (
            <div className="row gap-lg">
              <Button label={t("teacher", "bookCta")} icon="calendar-today" to={`/book/${teacher.id}`} />
              <Button variant="link" label={t("common", "message")} to="/messages" />
            </div>
          );
          return (
            <>
              <AppBar
                title={teacher.name}
                trailing={
                  <button type="button" className="icon-btn" onClick={toggleFavorite} aria-pressed={favorite} aria-label={t("teacher", favorite ? "unsave" : "save")}>
                    <Icon name={favorite ? "favorite" : "favorite-border"} color={favorite ? "var(--error)" : "var(--on-surface-variant)"} />
                  </button>
                }
              />
              <div className="content">
                <div className="split">
                  <div className="stack-lg">
                    <header className="profile-head">
                      <Avatar name={teacher.name} uri={teacher.avatar} size={wide ? 112 : 80} />
                      <div className="stack-sm gap-xs grow">
                        <div className="row gap-sm">
                          <h1 className={wide ? "t-display" : "t-title"}>{teacher.name}</h1>
                          <Icon name="verified" size={wide ? 24 : 20} color="var(--primary)" label={w("verified")} />
                        </div>
                        <p className="t-body">{teacher.headline}</p>
                        {teacher.credential ? <p className="t-label muted">{teacher.credential}</p> : null}
                        <p className="row-wrap gap-sm t-label muted mt-xs">
                          <span className="row gap-xs">
                            <Icon name="star" size={16} color="var(--secondary-container)" />
                            <strong className="c-on-surface">{fmtRating(teacher.rating)}</strong>
                            ({teacher.reviews})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="row gap-xs">
                            <Icon name="location-on" size={16} />
                            {teacher.city}
                          </span>
                        </p>
                      </div>
                    </header>

                    {teacher.tags.length ? (
                      <div className="row-wrap gap-sm">
                        {teacher.tags.map((tag) => (
                          <Chip key={tag} label={tag} tone="primary" />
                        ))}
                      </div>
                    ) : null}

                    <div className="group figures">
                      <div className="figure">
                        <span className="t-title num">{fmtRating(teacher.rating)}</span>
                        <span className="t-caption muted">{w("rating")}</span>
                      </div>
                      <div className="figure">
                        <span className="t-title num">{teacher.reviews}</span>
                        <span className="t-caption muted">{t("teacher", "reviewsTitle")}</span>
                      </div>
                      <div className="figure">
                        <span className="t-title num">{teacher.skills.length}</span>
                        <span className="t-caption muted">{t("teacher", "languagesTaught")}</span>
                      </div>
                    </div>

                    <div className="list-row intro-row">
                      <span className="play">
                        <Icon name="play-arrow" size={26} />
                      </span>
                      <span className="grow">
                        <span className="t-subheading block">{t("teacher", "videoTitle")}</span>
                        <span className="t-caption muted">{teacher.sampleLabel}</span>
                      </span>
                      <Icon name={teacher.sampleIcon} size={20} color="var(--on-surface-variant)" />
                    </div>

                    {teacher.skills.length ? (
                      <section>
                        <SectionHeader title={t("teacher", "languagesTaught")} />
                        <div className="group">
                          {teacher.skills.map((sk) => (
                            <div key={sk.label} className="list-row">
                              <span className="tile tile-sm">
                                <Icon name="record-voice-over" size={18} />
                              </span>
                              <span className="t-body grow">{sk.label}</span>
                              <Chip label={sk.level} tone="tertiary" />
                            </div>
                          ))}
                        </div>
                      </section>
                    ) : null}

                    <section>
                      <SectionHeader title={t("teacher", "reviewsTitle")} trailing={`${teacher.reviews} ${t("teacher", "reviewsTotal")}`} />
                      <div className="review-summary">
                        <span className="t-display num">{fmtRating(teacher.rating)}</span>
                        <span className="stack-sm gap-2xs">
                          <Stars value={teacher.rating} size={18} />
                          <span className="t-label muted">
                            {teacher.reviews} {t("teacher", "reviewsTotal")}
                          </span>
                        </span>
                      </div>
                      <Loader query={reviewsQuery}>
                        {(reviews) => (
                          <div className="reviews">
                            {reviews.map((r) => (
                              <article key={r.id} className="review">
                                <Avatar name={r.name} size={40} />
                                <div className="grow stack-sm gap-xs">
                                  <div className="row gap-sm">
                                    <span className="t-subheading grow clamp1">{r.name}</span>
                                    <span className="t-caption muted">{r.when}</span>
                                  </div>
                                  <Stars value={r.rating} size={14} />
                                  <p className="t-body">{r.text}</p>
                                </div>
                              </article>
                            ))}
                          </div>
                        )}
                      </Loader>
                    </section>
                  </div>

                  <aside className="aside-sticky">
                    <div className="panel">
                      <div className="stack-sm gap-xs">
                        <span className="row gap-xs t-label muted">
                          <Icon name={teacher.availability.icon} size={18} color="var(--tertiary)" />
                          {teacher.availability.label}
                        </span>
                        {teacher.availability.value ? <span className="t-heading">{teacher.availability.value}</span> : null}
                        {teacher.availability.note ? <span className="t-caption muted">{teacher.availability.note}</span> : null}
                      </div>
                      {teacher.trial ? (
                        <span>
                          <Chip label={teacher.trial} tone="secondary" icon="bolt" />
                        </span>
                      ) : null}
                      {wide ? (
                        actions
                      ) : null}
                      <hr className="divider" />
                      <p className="row-top gap-sm t-caption muted">
                        <Icon name="confirmation-number" size={16} color="var(--tertiary)" />
                        {t("booking", "passTitle")}
                      </p>
                    </div>
                  </aside>
                </div>
              </div>
              {wide ? null : (
                <div className="footer-bar">
                  <div className="footer-inner">{actions}</div>
                </div>
              )}
            </>
          );
        }}
      </Loader>
    </div>
  );
}


/** 5 → "5.0", 4.98 → "4.98", 4.9 → "4.9". */
const fmtRating = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(2))));

/** Five stars, filled to the rating (halves rounded). */
function Stars({ value, size }: { value: number; size: number }) {
  const full = Math.round(value);
  return (
    <span className="row gap-2xs" role="img" aria-label={`${fmtRating(value)}/5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Icon key={i} name={i < full ? "star" : "star-border"} size={size} color="var(--secondary-container)" />
      ))}
    </span>
  );
}
