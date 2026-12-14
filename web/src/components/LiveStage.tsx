/* The live video stage on the web: LiveKit's browser SDK (the app uses the
 * React Native one). The other party full size, yourself picture-in-picture.
 * Credentials come from POST /v1/sessions/{id}/join. */

import { useEffect } from "react";
import { LiveKitRoom, RoomAudioRenderer, VideoTrack, isTrackReference, useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track, type LocalVideoTrack } from "livekit-client";
import type { ClassroomJoin } from "../lib/api";
import { Avatar, Icon } from "./ui";

export type LiveStageProps = {
  join: ClassroomJoin;
  micOn: boolean;
  camOn: boolean;
  facing: "user" | "environment";
  remoteName: string;
  selfName: string;
  onDisconnected?: () => void;
  onError?: (message: string) => void;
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
      onDisconnected={props.onDisconnected}
      onError={(e) => props.onError?.(e.message)}
      onMediaDeviceFailure={() => props.onError?.("Camera or microphone unavailable. Check the browser's permission for this site.")}
      style={{ display: "contents" }}
    >
      <Stage {...props} />
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}

function Stage({ micOn, camOn, facing, remoteName, selfName, children }: LiveStageProps) {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const remote = tracks.find((t) => !t.participant.isLocal);
  const local = tracks.find((t) => t.participant.isLocal);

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

  const remoteHasVideo = remote && isTrackReference(remote) && !remote.publication.isMuted;
  const localHasVideo = camOn && local && isTrackReference(local);

  return (
    <div className="stage">
      {remoteHasVideo ? (
        <VideoTrack trackRef={remote} className="stage-video" />
      ) : (
        <div className="stage-waiting">
          <Avatar name={remoteName} size={64} />
          <span className="t-label">{remoteName}</span>
        </div>
      )}
      <div className="stage-self">
        {localHasVideo ? (
          <VideoTrack trackRef={local} className={`stage-video${facing === "user" ? " mirror" : ""}`} />
        ) : camOn ? (
          <Avatar name={selfName} size={34} />
        ) : (
          <Icon name="videocam-off" size={20} />
        )}
        <span className="stage-mic">
          <Icon name={micOn ? "mic" : "mic-off"} size={11} color={micOn ? "var(--tertiary-fixed-dim)" : "var(--error-container)"} />
        </span>
      </div>
      {children}
    </div>
  );
}
