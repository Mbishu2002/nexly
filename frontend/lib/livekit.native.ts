/* Installs the WebRTC globals livekit-client expects. Imported once, first
 * thing, by the root layout. Native only; see livekit.ts for web. */
import { registerGlobals } from "@livekit/react-native";

registerGlobals();
