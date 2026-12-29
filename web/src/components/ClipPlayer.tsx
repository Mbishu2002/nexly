import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Icon } from "./ui";

const SPEEDS = [1, 0.75, 1.25];

/** The pronunciation clip on a quiz question. Each press replays from the
 *  start at the chosen speed, which is how a tone drill is practised. */
export function ClipPlayer({ assetId, caption }: { assetId: string | null | undefined; caption: string }) {
  if (!assetId) return <Unavailable caption={caption} />;
  return <Loaded key={assetId} assetId={assetId} caption={caption} />;
}

function Loaded({ assetId, caption }: { assetId: string; caption: string }) {
  const playback = useQuery(() => api.getPlayback(assetId), [assetId]);
  if (playback.error) return <Unavailable caption={caption} />;
  return <Player url={playback.data?.url} caption={caption} />;
}

function Player({ url, caption }: { url: string | undefined; caption: string }) {
  const { t } = useI18n();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!url) return;
    const a = new Audio(url);
    a.preload = "auto";
    a.oncanplay = () => setReady(true);
    a.onplay = () => setPlaying(true);
    a.onpause = a.onended = () => setPlaying(false);
    a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
    audio.current = a;
    return () => {
      a.pause();
      audio.current = null;
    };
  }, [url]);

  const press = () => {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      return;
    }
    a.playbackRate = speed;
    a.currentTime = 0;
    a.play().catch(() => setPlaying(false));
  };

  return (
    <div className="clip">
      <button type="button" className="clip-play" onClick={press} disabled={!ready} aria-label={t("quiz", "listen")}>
        {ready ? <Icon name={playing ? "pause" : "play-arrow"} size={34} /> : <span className="spinner" aria-hidden="true" />}
      </button>
      <span className="grow stack-sm">
        <span className="row between">
          <span className="t-subheading">{t("quiz", "listen")}</span>
          <button type="button" className="linkish num" aria-label={`${t("quiz", "speed")}: ${speed}x`} onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}>
            {speed}x
          </button>
        </span>
        <span className="track">
          <span className="fill block" style={{ width: `${progress * 100}%` }} />
        </span>
        <span className="t-label muted">{caption}</span>
      </span>
    </div>
  );
}

function Unavailable({ caption }: { caption: string }) {
  const { t } = useI18n();
  return (
    <div className="clip">
      <span className="clip-play off" aria-hidden="true">
        <Icon name="volume-off" size={28} />
      </span>
      <span className="grow">
        <span className="t-subheading block">{t("quiz", "noAudio")}</span>
        <span className="t-label muted">{caption}</span>
      </span>
    </div>
  );
}
