import Svg, { Path } from "react-native-svg";
import { GOOGLE_MARK } from "@/lib/brands";

export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox={GOOGLE_MARK.viewBox}>
      {GOOGLE_MARK.paths.map(([fill, d]) => (
        <Path key={fill} fill={fill} d={d} />
      ))}
    </Svg>
  );
}
