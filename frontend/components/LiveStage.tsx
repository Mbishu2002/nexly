import { StageFrame, type LiveStageProps } from "./StageFrame";
import { Avatar, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors } from "@/lib/theme";

/* The app opened in a browser. The LiveKit React Native SDK is native-only;
 * Metro picks LiveStage.native.tsx on iOS and Android. */
export function LiveStage({ waitingFor, children }: LiveStageProps) {
  const { t } = useI18n();
  return (
    <StageFrame>
      <Avatar name={waitingFor} size={72} />
      <Txt center color={colors.inverseOnSurface}>
        {t("classroom", "webOnly")}
      </Txt>
      {children}
    </StageFrame>
  );
}
