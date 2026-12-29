/* The live video stage on the web: LiveKit's browser SDK (the app uses the
 * React Native one). The others fill the stage, yourself in the corner.
 * Credentials come from POST /v1/sessions/{id}/join. */

import { useEffect, useState } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useDataChannel,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
} from "@livekit/components-react";
import { Track, type LocalVideoTrack } from "livekit-client";
import type { ClassroomJoin } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Avatar, Icon } from "./ui";

/** What people in the room tell each other besides sound and picture. */
export type Signal = { type: "reaction"; emoji: string } | { type: "hand"; up: boolean };

const TOPIC = "nexly";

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

export function LiveStage(props: LiveStageProps) {
  return (
    <LiveKitRoom
      serverUrl={props.join.url}
      token={props.join.token}
      connect
      audio
      video
      options={{ adaptiveStream: true, dynacast: true }}
      onError={() => props.onError("connection")}
      onMediaDeviceFailure={() => props.onError("device")}
      className="stage-room"
    >
      <Stage {...props} />
      <RoomAudioRenderer />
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
    sender.current = (s) => void send(new TextEncoder().encode(JSON.stringify(s)), { reliable: true }).catch(() => {});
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
  const localHasVideo = camOn && local && isTrackReference(local);

  return (
    <div className="stage">
      {others.length === 0 ? (
        <div className="stage-waiting">
          <Avatar name={waitingFor} size={88} />
          <span className="t-body" role="status">
            {fill(t("classroom", "waitingFor"), { name: waitingFor })}
          </span>
        </div>
      ) : (
        <div className={`stage-tiles${others.length > 1 ? " many" : ""}`}>
          {others.map((p) => {
            const track = cameraOf(p.identity);
            const name = p.name || waitingFor;
            return (
              <div key={p.identity} className="stage-tile">
                {track && isTrackReference(track) && !track.publication.isMuted ? (
                  <VideoTrack trackRef={track} className="stage-video" />
                ) : (
                  <Avatar name={name} size={others.length > 1 ? 56 : 88} />
                )}
                <span className="stage-name t-label">
                  {p.isMicrophoneEnabled ? null : <Icon name="mic-off" size={16} />}
                  {name}
                  {hands.includes(p.identity) ? <Icon name="front-hand" size={16} label={t("classroom", "raised")} /> : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="stage-self">
        {localHasVideo ? <VideoTrack trackRef={local} className={`stage-video${facing === "user" ? " mirror" : ""}`} /> : <Avatar name={selfName} size={40} />}
        {handUp ? (
          <span className="stage-hand">
            <Icon name="front-hand" size={16} />
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}
