import { StyleSheet, View } from "react-native";
import { Avatar, Icon, Txt } from "./ui";
import type { ClassroomJoin } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, stage } from "@/lib/theme";

export type LiveStageProps = {
  join: ClassroomJoin;
  micOn: boolean;
  camOn: boolean;
  facing: "user" | "environment";
  remoteName: string;
  selfName: string;
  onDisconnected?: () => void;
  /** Overlays drawn on top of the stage (reactions). */
  children?: React.ReactNode;
};

/* Web fallback. The LiveKit React Native SDK is native-only; Metro picks
 * LiveStage.native.tsx on iOS and Android. Live lessons run in the mobile app. */
export function LiveStage({ remoteName, children }: LiveStageProps) {
  const { t } = useI18n();
  return (
    <View style={s.stage}>
      <Avatar name={remoteName} size={64} />
      <Txt variant="label" color={colors.inverseOnSurface}>
        {remoteName}
      </Txt>
      <View style={s.hint}>
        <Icon name="phone-iphone" size={14} color={colors.inverseOnSurface} />
        <Txt variant="micro" color={colors.inverseOnSurface}>
          {t("classroom", "webOnly")}
        </Txt>
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  stage: {
    height: 230,
    borderRadius: radius.lg,
    backgroundColor: stage.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  hint: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
});
