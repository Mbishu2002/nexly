import { ActivityIndicator, StyleSheet, View } from "react-native";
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
      <View style={[s.frame, s.center]}>
        <Icon name="videocam-off" size={26} color={colors.inverseOnSurface} />
        <Txt variant="label" color={colors.inverseOnSurface}>
          {errorLabel}
        </Txt>
      </View>
    );
  }
  if (!playback.data) {
    return (
      <View style={[s.frame, s.center]}>
        <ActivityIndicator color={colors.inverseOnSurface} />
      </View>
    );
  }
  // Keyed on the URL so a new signed link builds a fresh player.
  return <Player key={playback.data.url} url={playback.data.url} />;
}

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  return (
    <View style={s.frame}>
      <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls fullscreenOptions={{ enable: true }} contentFit="contain" />
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.inverseSurface,
  },
  center: { alignItems: "center", justifyContent: "center", gap: spacing.sm },
});
