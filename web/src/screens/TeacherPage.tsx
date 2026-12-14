import { useEffect, useState } from "react";
import { AppBar, Avatar, Button, Card, Chip, Empty, Icon, Loader, Rating, SectionHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

export default function TeacherPage({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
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
          const actions = (
            <div className="btn-row">
              <Button variant="outlined" label={t("common", "message")} icon="chat-bubble-outline" to="/messages" />
              <Button label={t("teacher", "bookCta")} icon="calendar-today" to={`/book/${teacher.id}`} />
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
                    <div className="stack-sm" style={{ alignItems: "center", textAlign: "center", gap: 6 }}>
                      <Avatar name={teacher.name} uri={teacher.avatar} size={84} />
                      <div className="row">
                        <h1 className="t-title">{teacher.name}</h1>
                        <Icon name="verified" size={18} color="var(--primary)" label="Verified" />
                      </div>
                      <p className="t-label muted">{teacher.headline}</p>
                      <p className="t-caption muted">{teacher.credential}</p>
                      <div className="row">
                        <Rating value={teacher.rating} count={teacher.reviews} />
                        <span className="t-label muted">· {teacher.city}</span>
                      </div>
                      <div className="row-wrap" style={{ justifyContent: "center" }}>
                        {teacher.tags.map((tag) => (
                          <Chip key={tag} label={tag} tone="primary" />
                        ))}
                      </div>
                    </div>

                    <Card className="row" >
                      <span className="play">
                        <Icon name="play-arrow" size={26} />
                      </span>
                      <span className="grow">
                        <span className="t-subheading" style={{ display: "block" }}>{t("teacher", "videoTitle")}</span>
                        <span className="t-caption muted">{teacher.sampleLabel}</span>
                      </span>
                      <Icon name={teacher.sampleIcon} size={20} color="var(--on-surface-variant)" />
                    </Card>

                    <section>
                      <SectionHeader title={t("teacher", "languagesTaught")} />
                      <div className="stack" style={{ gap: 8 }}>
                        {teacher.skills.map((sk) => (
                          <div key={sk.label} className="band band-neutral" style={{ background: "var(--surface-low)", padding: "10px 12px" }}>
                            <Icon name="record-voice-over" size={18} color="var(--primary)" />
                            <span className="t-body grow">{sk.label}</span>
                            <Chip label={sk.level} tone="tertiary" />
                          </div>
                        ))}
                      </div>
                    </section>

                    <section>
                      <SectionHeader title={t("teacher", "reviewsTitle")} trailing={`${teacher.reviews} ${t("teacher", "reviewsTotal")}`} />
                      <Loader query={reviewsQuery}>
                        {(reviews) => (
                          <div className="grid grid-2">
                            {reviews.map((r) => (
                              <Card key={r.id} className="stack" flat>
                                <div className="row" style={{ gap: 12 }}>
                                  <Avatar name={r.name} size={36} />
                                  <span className="grow">
                                    <span className="t-subheading" style={{ display: "block" }}>{r.name}</span>
                                    <span className="t-caption muted">{r.when}</span>
                                  </span>
                                  <span className="row" style={{ gap: 2 }} aria-label={`${r.rating}/5`}>
                                    {Array.from({ length: r.rating }).map((_, i) => (
                                      <Icon key={i} name="star" size={13} color="var(--secondary-container)" />
                                    ))}
                                  </span>
                                </div>
                                <p className="t-caption muted">{r.text}</p>
                              </Card>
                            ))}
                          </div>
                        )}
                      </Loader>
                    </section>
                  </div>

                  <aside className="aside-sticky">
                    <Card className="stack tint-tertiary" flat>
                      <span className="row t-label muted">
                        <Icon name={teacher.availability.icon} size={18} color="var(--tertiary)" />
                        {teacher.availability.label}
                      </span>
                      <span className="t-heading">{teacher.availability.value}</span>
                      {teacher.availability.note ? <span className="t-caption muted">{teacher.availability.note}</span> : null}
                      <span>
                        <Chip label={teacher.trial} tone="secondary" icon="bolt" />
                      </span>
                    </Card>
                    <div className="footer-bar inline-wide">
                      <div className="footer-inner">{actions}</div>
                    </div>
                  </aside>
                </div>
              </div>
            </>
          );
        }}
      </Loader>
    </div>
  );
}

