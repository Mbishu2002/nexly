import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { Icon } from "./ui";

type Props = {
  assetId: string | null | undefined;
  rate: number;
  title: string;
  hint: string;
  unavailable: string;
  trailing?: string;
};

/** The pronunciation clip on a quiz question. Each press replays from the
 *  start at the chosen speed, which is how a tone drill is practised. */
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
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const a = new Audio(props.url);
    a.preload = "auto";
    a.oncanplay = () => setReady(true);
    a.onplay = () => setPlaying(true);
    a.onpause = a.onended = () => setPlaying(false);
    audio.current = a;
    return () => {
      a.pause();
      audio.current = null;
    };
  }, [props.url]);

  const play = () => {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      return;
    }
    a.playbackRate = props.rate;
    a.currentTime = 0;
    a.play().catch(() => setPlaying(false));
  };

  return <Shell {...props} icon={playing ? "pause" : "volume-up"} loading={!ready} onClick={play} />;
}

function Shell({
  title,
  hint,
  trailing,
  icon,
  loading,
  disabled,
  onClick,
}: Props & { icon: string; loading?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className="clip" onClick={onClick} disabled={disabled || loading}>
      <span className="clip-icon">{loading ? <span className="spinner" aria-hidden="true" /> : <Icon name={icon} size={26} />}</span>
      <span className="grow">
        <span className="t-subheading" style={{ display: "block" }}>{title}</span>
        <span className="t-caption" style={{ color: "var(--primary-fixed)" }}>{hint}</span>
      </span>
      {trailing ? <span className="t-micro" style={{ color: "var(--primary-fixed-dim)" }}>{trailing}</span> : null}
    </button>
  );
}
