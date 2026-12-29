import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AudioSession, LiveKitRoom, VideoTrack, isTrackReference, useDataChannel, useLocalParticipant, useRemoteParticipants, useTracks } from "@livekit/react-native";
import { Track, type LocalVideoTrack } from "livekit-client";
import { StageFrame, type LiveStageProps, type Signal } from "./StageFrame";
import { Avatar, Icon, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, stage } from "@/lib/theme";

const TOPIC = "nexly";

/* The live video stage: the others fill it, yourself in the corner.
 * Connection details come from POST /v1/sessions/{id}/join. */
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
      audio
      video
      options={{ adaptiveStream: { pixelDensity: "screen" } }}
      onError={() => props.onError("connection")}
      onMediaDeviceFailure={() => props.onError("device")}
    >
      <Stage {...props} />
    </LiveKitRoom>
  );
}

function Stage({ micOn, camOn, handUp, facing, waitingFor, selfName, sender, onReaction, children }: LiveStageProps) {
  const { t, fill } = useI18n();
  const { localParticipant } = useLocalParticipant();
  const others = useRemoteParticipants();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const [hands, setHands] = useState<string[]>([]);

  const { send } = useDataChannel(TOPIC, (m) => {
    let signal: Signal;
    try {
      signal = JSON.parse(new TextDecoder().decode(m.payload)) as Signal;
    } catch {
      return;
    }
    const who = m.from?.identity;
    if (signal.type === "reaction") onReaction(String(signal.emoji).slice(0, 4));
    else if (signal.type === "hand" && who) setHands((h) => [...h.filter((x) => x !== who), ...(signal.up ? [who] : [])]);
  });
  useEffect(() => {
    sender.current = (x) => void send(new TextEncoder().encode(JSON.stringify(x)), { reliable: true }).catch(() => {});
    return () => {
      sender.current = null;
    };
  }, [send, sender]);

  // Someone who joins later still learns that this hand is up.
  const count = others.length;
  useEffect(() => {
    if (handUp && count) sender.current?.({ type: "hand", up: true });
    // Only when someone arrives: the button sends its own changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Toggles apply to the live room without reconnecting.
  useEffect(() => {
    localParticipant.setMicrophoneEnabled(micOn).catch(() => {});
  }, [localParticipant, micOn]);
  useEffect(() => {
    localParticipant.setCameraEnabled(camOn).catch(() => {});
  }, [localParticipant, camOn]);
  useEffect(() => {
    const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as LocalVideoTrack | undefined;
    track?.restartTrack({ facingMode: facing }).catch(() => {});
  }, [localParticipant, facing]);

  const cameraOf = (identity: string) => tracks.find((x) => x.participant.identity === identity);
  const local = cameraOf(localParticipant.identity);

  return (
    <StageFrame>
      {others.length === 0 ? (
        <>
          <Avatar name={waitingFor} size={72} />
          <Txt center color={colors.inverseOnSurface}>
            {fill(t("classroom", "waitingFor"), { name: waitingFor })}
          </Txt>
        </>
      ) : (
        <View style={s.tiles}>
          {others.map((p) => {
            const track = cameraOf(p.identity);
            const name = p.name || waitingFor;
            return (
              <View key={p.identity} style={[s.tile, others.length > 1 && { flexBasis: "45%" }]}>
                {track && isTrackReference(track) && !track.publication.isMuted ? (
                  <VideoTrack trackRef={track} style={StyleSheet.absoluteFill} objectFit="cover" />
                ) : (
                  <Avatar name={name} size={others.length > 1 ? 48 : 72} />
                )}
                <View style={s.name}>
                  {p.isMicrophoneEnabled ? null : <Icon name="mic-off" size={16} color={colors.inverseOnSurface} />}
                  <Txt variant="label" numberOfLines={1} color={colors.inverseOnSurface}>
                    {name}
                  </Txt>
                  {hands.includes(p.identity) ? <Icon name="front-hand" size={16} color={colors.secondaryContainer} label={t("classroom", "raised")} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
      <View style={s.self}>
        {camOn && local && isTrackReference(local) ? (
          <VideoTrack trackRef={local} style={StyleSheet.absoluteFill} objectFit="cover" mirror={facing === "user"} />
        ) : (
          <Avatar name={selfName} size={36} />
        )}
        {handUp ? (
          <View style={s.hand}>
            <Icon name="front-hand" size={16} color={colors.secondaryContainer} />
          </View>
        ) : null}
      </View>
      {children}
    </StageFrame>
  );
}

const s = StyleSheet.create({
  tiles: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, flexDirection: "row", flexWrap: "wrap", gap: 2 },
  tile: { flexGrow: 1, flexBasis: "100%", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: stage.surface },
  name: { position: "absolute", left: spacing.sm, bottom: spacing.sm, maxWidth: "60%", flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.pill, backgroundColor: stage.chip },
  self: { position: "absolute", right: spacing.sm, bottom: spacing.sm, width: 84, height: 112, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: stage.raised },
  hand: { position: "absolute", left: spacing.xs, top: spacing.xs },
});
