import { View } from "react-native";
import { AppBar } from "@/components/AppBar";
import { CourseRow } from "@/components/CourseRow";
import { Body, Loader, Page } from "@/components/Screen";
import { Empty, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";

/** Every recorded course. The Lessons tab lists only the started ones. */
export default function Courses() {
  const { t } = useI18n();
  const query = useQuery((o) => api.listCourses(o));
  return (
    <Page>
      <AppBar title={t("lessons", "coursesTitle")} fallback="/lessons" />
      <Body tight>
        <Txt muted>{t("course", "catalogueLead")}</Txt>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="play-circle-outline">{t("course", "catalogueEmpty")}</Empty>
            ) : (
              <View>
                {list.map((c) => (
                  <CourseRow key={c.id} course={c} />
                ))}
              </View>
            )
          }
        </Loader>
      </Body>
    </Page>
  );
}
