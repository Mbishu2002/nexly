import { Image, StyleSheet, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Icon, Txt } from "./ui";
import { api, useQuery } from "@/hooks/useApi";
import { colors, radius, spacing } from "@/lib/theme";

/** Plays a stored media asset. The backend checks entitlement and returns a
 *  short-lived signed URL, so the URL is fetched per mount and never cached. */
export function AssetVideo({ assetId, errorLabel }: { assetId: string; errorLabel: string }) {
  const playback = useQuery(() => api.getPlayback(assetId), [assetId]);
  if (playback.error) {
    return (
      <MediaFrame>
        <Icon name="videocam-off" size={26} color={colors.inverseOnSurface} />
        <Txt variant="label" color={colors.inverseOnSurface}>
          {errorLabel}
        </Txt>
      </MediaFrame>
    );
  }
  // The same frame, empty, until the link arrives: nothing jumps.
  return playback.data ? <VideoFrame url={playback.data.url} /> : <MediaFrame />;
}

/** Plays a public address. */
export function VideoFrame({ url }: { url: string }) {
  // Keyed on the address so a new one builds a fresh player.
  return <Player key={url} url={url} />;
}

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  return (
    <MediaFrame>
      <VideoView player={player} style={s.video} nativeControls fullscreenOptions={{ enable: true }} contentFit="contain" />
    </MediaFrame>
  );
}

/** A 16:9 picture area. `brand` stands in for a video that is not there. */
export function MediaFrame({ children, brand }: { children?: React.ReactNode; brand?: boolean }) {
  return (
    <View style={[s.frame, brand && { backgroundColor: colors.primary }]}>
      {brand ? <Image source={require("../assets/ndop.png")} style={s.video} resizeMode="repeat" /> : null}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  // Sized, not only pinned: in a browser a pinned video keeps its own size.
  video: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  frame: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.inverseSurface, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.lg },
});
