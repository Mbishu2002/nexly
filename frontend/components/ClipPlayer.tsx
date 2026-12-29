import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Button, Icon, ProgressBar, Txt } from "./ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";

const SPEEDS = [1, 0.75, 1.25];

/** The pronunciation clip on a quiz question. Each press replays from the
 *  start at the chosen speed, which is how a tone drill is practised. */
export function ClipPlayer({ assetId, caption }: { assetId: string | null | undefined; caption: string }) {
  if (!assetId) return <Unavailable caption={caption} />;
  return <Loaded key={assetId} assetId={assetId} caption={caption} />;
}

function Loaded({ assetId, caption }: { assetId: string; caption: string }) {
  const playback = useQuery(() => api.getPlayback(assetId), [assetId]);
  // Kept from the first answer: a fresh link would rebuild the player.
  const [url, setUrl] = useState<string>();
  if (!url && playback.data) setUrl(playback.data.url);
  if (playback.error && !url) return <Unavailable caption={caption} />;
  return url ? <Player url={url} caption={caption} /> : <Clip caption={caption} />;
}

function Player({ url, caption }: { url: string; caption: string }) {
  const { t } = useI18n();
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1);
  const press = async () => {
    if (status.playing) return player.pause();
    player.setPlaybackRate(speed);
    await player.seekTo(0);
    player.play();
  };
  return (
    <Clip
      caption={caption}
      icon={status.isLoaded ? (status.playing ? "pause" : "play-arrow") : undefined}
      onPress={press}
      progress={status.duration ? status.currentTime / status.duration : 0}
      speed={<Button variant="text" label={`${t("quiz", "speed")} ${speed}x`} onPress={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} />}
    />
  );
}

function Clip({ caption, icon, onPress, progress = 0, speed }: { caption: string; icon?: "pause" | "play-arrow"; onPress?: () => void; progress?: number; speed?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <View style={s.clip}>
      <Pressable onPress={onPress} disabled={!icon} accessibilityRole="button" accessibilityLabel={t("quiz", "listen")} style={({ pressed }) => [s.play, pressed && { opacity: 0.8 }]}>
        {icon ? <Icon name={icon} size={34} color={colors.onPrimary} /> : <ActivityIndicator color={colors.onPrimary} />}
      </Pressable>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={s.head}>
          <Txt variant="subheading">{t("quiz", "listen")}</Txt>
          {speed}
        </View>
        <ProgressBar value={progress} />
        <Txt variant="label" muted>
          {caption}
        </Txt>
      </View>
    </View>
  );
}

function Unavailable({ caption }: { caption: string }) {
  const { t } = useI18n();
  return (
    <View style={s.clip}>
      <View style={[s.play, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Icon name="volume-off" size={28} color={colors.onSurfaceVariant} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="subheading">{t("quiz", "noAudio")}</Txt>
        <Txt variant="label" muted>
          {caption}
        </Txt>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  clip: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  play: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 24 },
});
