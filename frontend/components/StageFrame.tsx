import { StyleSheet, View } from "react-native";
import { layout, spacing, stage } from "@/lib/theme";
import type { ClassroomJoin } from "@/lib/api/types";

/** What people in the room tell each other besides sound and picture. The
 *  website sends the same (web/src/components/LiveStage.tsx). */
export type Signal = { type: "reaction"; emoji: string } | { type: "hand"; up: boolean };

export type LiveStageProps = {
  join: ClassroomJoin;
  micOn: boolean;
  camOn: boolean;
  handUp: boolean;
  facing: "user" | "environment";
  /** Who is expected, shown until someone is there. */
  waitingFor: string;
  selfName: string;
  /** Filled with the function that sends a signal to the room. */
  sender: React.RefObject<((s: Signal) => void) | null>;
  onReaction: (emoji: string) => void;
  onError: (kind: "device" | "connection") => void;
  children?: React.ReactNode;
};

/** The dark area the video sits in, edge to edge. */
export function StageFrame({ children }: { children: React.ReactNode }) {
  return <View style={s.stage}>{children}</View>;
}

const s = StyleSheet.create({
  stage: { width: "100%", aspectRatio: 4 / 3, maxHeight: 420, overflow: "hidden", backgroundColor: stage.surface, alignItems: "center", justifyContent: "center", gap: spacing.md, paddingHorizontal: layout.gutter },
});
