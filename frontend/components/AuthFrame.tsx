import { View } from "react-native";
import Logo from "./Logo";
import { Body, LocaleToggle, Page } from "./Screen";
import { Txt } from "./ui";
import { layout, spacing } from "@/lib/theme";

/** The page around signing in. */
export function AuthFrame({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: layout.gutter, height: 60 }}>
        <Logo size={36} />
        <LocaleToggle />
      </View>
      <Body tight>
        <View style={{ gap: spacing.xs, marginTop: spacing.xl }}>
          <Txt variant="display">{title}</Txt>
          {lead ? <Txt muted>{lead}</Txt> : null}
        </View>
        {children}
      </Body>
    </Page>
  );
}
