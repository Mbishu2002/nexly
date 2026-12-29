import { CourseRow } from "../components/CourseRow";
import { AppBar, Empty, Loader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/* Every recorded course. The Lessons page lists only the started ones. */
export default function Courses() {
  const { t } = useI18n();
  const query = useQuery((o) => api.listCourses(o));
  return (
    <div className="screen">
      <AppBar title={t("lessons", "coursesTitle")} fallback="/lessons" />
      <div className="content content-tight">
        <p className="t-body muted measure">{t("course", "catalogueLead")}</p>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="play-circle-outline">{t("course", "catalogueEmpty")}</Empty>
            ) : (
              <div className="course-list">
                {list.map((c) => (
                  <CourseRow key={c.id} course={c} />
                ))}
              </div>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
