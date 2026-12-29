import { useState } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Icon, IconButton, Row, Sheet, Txt, type IconName } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors } from "@/lib/theme";

export type MenuItem = { icon: IconName; label: string; danger?: boolean; to?: Href; onPress?: () => void };

/** iOS drops a dialog opened while the sheet is still closing. */
const SETTLE_MS = Platform.OS === "ios" ? 350 : 0;

/** The three dots: what else can be done here, in a sheet. `title` says what
 *  the actions are about. */
export function MoreMenu({ title, items, style }: { title: string; items: MenuItem[]; style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <IconButton name="more-vert" color={colors.onSurfaceVariant} label={`${t("common", "more")}: ${title}`} onPress={() => setOpen(true)} style={[{ marginRight: -11 }, style]} />
      <Sheet open={open} title={title} onClose={() => setOpen(false)}>
        {items.map((x) => (
          <Row
            key={x.label}
            lead={<Icon name={x.icon} size={24} color={x.danger ? colors.error : colors.onSurfaceVariant} />}
            title={
              <Txt variant="subheading" color={x.danger ? colors.error : undefined}>
                {x.label}
              </Txt>
            }
            trailing={<View />}
            onPress={() => {
              setOpen(false);
              setTimeout(() => (x.to ? router.push(x.to) : x.onPress?.()), SETTLE_MS);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
