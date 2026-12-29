import { AppBar } from "./AppBar";
import { Page } from "./Screen";
import { lastSpace } from "@/lib/space";

export function SettingsPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Page>
      <AppBar title={title} fallback={lastSpace() === "teacher" ? "/me" : "/profile"} />
      {children}
    </Page>
  );
}
