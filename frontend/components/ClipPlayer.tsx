import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Icon, Txt } from "./ui";
import { api, useQuery } from "@/hooks/useApi";
import { colors, radius, spacing } from "@/lib/theme";

type Props = {
  /** Null when no recording exists yet: the player shows as unavailable. */
  assetId: string | null | undefined;
  /** 0.75, 1, 1.25... */
  rate: number;
  title: string;
  hint: string;
  unavailable: string;
  trailing?: string;
};

/** The pronunciation clip on a quiz question. Tapping replays from the start
 *  at the chosen speed, which is how a tone drill is practised. */
export function ClipPlayer(props: Props) {
  if (!props.assetId) return <Shell {...props} icon="volume-off" hint={props.unavailable} disabled />;
  return <Loaded key={props.assetId} {...props} assetId={props.assetId} />;
}

function Loaded(props: Props & { assetId: string }) {
  const playback = useQuery(() => api.getPlayback(props.assetId), [props.assetId]);
  if (playback.error) return <Shell {...props} icon="volume-off" hint={props.unavailable} disabled />;
  if (!playback.data) return <Shell {...props} icon="volume-up" loading disabled />;
  return <Playing {...props} url={playback.data.url} />;
}

function Playing(props: Props & { url: string }) {
  const player = useAudioPlayer(props.url);
  const status = useAudioPlayerStatus(player);

  const play = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    player.setPlaybackRate(props.rate);
    player.seekTo(0);
    player.play();
  };

  return (
    <Shell
      {...props}
      icon={status.playing ? "pause" : "volume-up"}
      loading={!status.isLoaded}
      onPress={play}
    />
  );
}

function Shell({
  title,
  hint,
  trailing,
  icon,
  loading,
  disabled,
  onPress,
}: Props & {
  icon: "volume-up" | "volume-off" | "pause";
  loading?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.player, disabled && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
    >
      <View style={s.icon}>
        {loading ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Icon name={icon} size={26} color={colors.onPrimary} />
        )}
      </View>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Txt variant="subheading" color={colors.onPrimary}>
          {title}
        </Txt>
        <Txt variant="caption" color={colors.primaryFixed}>
          {hint}
        </Txt>
      </View>
      {trailing ? (
        <Txt variant="micro" color={colors.primaryFixedDim}>
          {trailing}
        </Txt>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  player: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.xl,
    backgroundColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
});
