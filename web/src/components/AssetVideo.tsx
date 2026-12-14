import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { Icon } from "./ui";

/** Plays a stored media asset from a short-lived signed URL, fetched per mount. */
export function AssetVideo({ assetId, errorLabel }: { assetId: string; errorLabel: string }) {
  const playback = useQuery(() => api.getPlayback(assetId), [assetId]);
  if (playback.error) {
    return (
      <div className="media-frame">
        <Icon name="videocam-off" size={26} />
        <span className="t-label">{errorLabel}</span>
      </div>
    );
  }
  if (!playback.data) {
    return (
      <div className="media-frame">
        <span className="spinner" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="media-frame">
      <video key={playback.data.url} src={playback.data.url} controls preload="metadata" />
    </div>
  );
}
