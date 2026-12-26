import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useTracks,
} from "@livekit/react-native";
import { Track, type LocalVideoTrack } from "livekit-client";
import { Avatar, Icon, Txt } from "./ui";
import { colors, radius, spacing, border, stage } from "@/lib/theme";
import type { LiveStageProps } from "./LiveStage";

/* The live video stage: the other party full-size, yourself picture-in-
 * picture. Connection details come from POST /v1/sessions/{id}/join. */
export function LiveStage(props: LiveStageProps) {
  // iOS needs an active audio session before WebRTC opens the microphone.
  useEffect(() => {
    AudioSession.startAudioSession();
    return () => {
      AudioSession.stopAudioSession();
    };
  }, []);

  return (
    <LiveKitRoom
      serverUrl={props.join.url}
      token={props.join.token}
      connect
      // Publish both on connect; the mic/camera toggles are applied by the
      // effects in <Stage>, so the room is not reconnected when they change.
      audio
      video
      options={{ adaptiveStream: { pixelDensity: "screen" } }}
      onDisconnected={props.onDisconnected}
    >
      <Stage {...props} />
    </LiveKitRoom>
  );
}

function Stage({ micOn, camOn, facing, remoteName, selfName, children }: LiveStageProps) {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const remote = tracks.find((t) => !t.participant.isLocal);
  const local = tracks.find((t) => t.participant.isLocal);

  useEffect(() => {
    localParticipant.setMicrophoneEnabled(micOn).catch(() => {});
  }, [localParticipant, micOn]);

  useEffect(() => {
    localParticipant.setCameraEnabled(camOn).catch(() => {});
  }, [localParticipant, camOn]);

  useEffect(() => {
    const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as
      | LocalVideoTrack
      | undefined;
    track?.restartTrack({ facingMode: facing }).catch(() => {});
  }, [localParticipant, facing]);

  const remoteHasVideo = remote && isTrackReference(remote) && !remote.publication.isMuted;
  const localHasVideo = camOn && local && isTrackReference(local);

  return (
    <View style={s.stage}>
      {remoteHasVideo ? (
        <VideoTrack trackRef={remote} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : (
        <View style={s.waiting}>
          <Avatar name={remoteName} size={64} />
          <Txt variant="label" color={colors.inverseOnSurface}>
            {remoteName}
          </Txt>
        </View>
      )}

      <View style={s.self}>
        {localHasVideo ? (
          <VideoTrack
            trackRef={local}
            style={StyleSheet.absoluteFill}
            objectFit="cover"
            mirror={facing === "user"}
          />
        ) : camOn ? (
          <Avatar name={selfName} size={34} />
        ) : (
          <Icon name="videocam-off" size={20} color={colors.inverseOnSurface} />
        )}
        <View style={s.selfLabel}>
          <Icon
            name={micOn ? "mic" : "mic-off"}
            size={11}
            color={micOn ? colors.tertiaryFixedDim : colors.errorContainer}
          />
        </View>
      </View>

      {children}
    </View>
  );
}

const s = StyleSheet.create({
  stage: {
    height: 230,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: stage.surface,
  },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  self: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 92,
    height: 124,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.inverseSurface,
    borderWidth: border.hairline,
    borderColor: stage.tileOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  selfLabel: {
    position: "absolute",
    left: 6,
    bottom: 6,
    backgroundColor: stage.chip,
    borderRadius: radius.pill,
    padding: spacing.xs,
  },
});
