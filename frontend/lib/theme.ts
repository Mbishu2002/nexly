/* Material 3 tokens lifted verbatim from the Stitch "Nexly Language Learning
   Platform" project (seed #295ea8). design/stitch/html/* is the source of
   truth — keep these in sync when the designs change. */

export const colors = {
  primary: "#003e80",
  onPrimary: "#ffffff",
  primaryContainer: "#1e56a0",
  onPrimaryContainer: "#b4cdff",
  primaryFixed: "#d6e3ff",
  primaryFixedDim: "#aac7ff",
  onPrimaryFixed: "#001b3e",
  onPrimaryFixedVariant: "#00458d",
  inversePrimary: "#aac7ff",

  secondary: "#a04100",
  onSecondary: "#ffffff",
  secondaryContainer: "#fc7728",
  onSecondaryContainer: "#5d2300",
  secondaryFixed: "#ffdbcb",
  secondaryFixedDim: "#ffb693",
  onSecondaryFixed: "#341000",
  onSecondaryFixedVariant: "#7a3000",

  tertiary: "#004842",
  onTertiary: "#ffffff",
  tertiaryContainer: "#00625a",
  onTertiaryContainer: "#72dfd1",
  tertiaryFixed: "#89f5e7",
  tertiaryFixedDim: "#6bd8cb",
  /** Soft ground for good news in a call-out. */
  tertiarySoft: "#d3f2ec",
  onTertiaryFixed: "#00201d",
  onTertiaryFixedVariant: "#005049",

  error: "#ba1a1a",
  onError: "#ffffff",
  errorContainer: "#ffdad6",
  onErrorContainer: "#93000a",

  background: "#faf8ff",
  onBackground: "#131b2e",
  surface: "#faf8ff",
  onSurface: "#131b2e",
  surfaceVariant: "#dae2fd",
  onSurfaceVariant: "#424751",
  surfaceBright: "#faf8ff",
  surfaceDim: "#d2d9f4",
  surfaceTint: "#295ea8",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f2f3ff",
  surfaceContainer: "#eaedff",
  surfaceContainerHigh: "#e2e7ff",
  surfaceContainerHighest: "#dae2fd",
  inverseSurface: "#283044",
  inverseOnSurface: "#eef0ff",

  outline: "#737782",
  outlineVariant: "#c2c6d3",
} as const;

/** The live classroom is a dark stage, darker than inverseSurface. Shared
 *  with web/src/styles.css (--stage-*). */
export const stage = {
  background: colors.onSurface,
  surface: "#1b2335",
  raised: "#2a3448",
  outline: "rgba(255,255,255,0.12)",
  /** Hairline on video tiles over a dark picture. */
  tileOutline: "rgba(255,255,255,0.18)",
  /** Translucent fills over dark or primary surfaces. */
  overlay: "rgba(255,255,255,0.16)",
  chip: "rgba(0,0,0,0.45)",
} as const;

/** Dims the page behind a dialog or sheet. */
export const scrim = "rgba(19,27,46,0.45)";

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

/** The 4pt spacing scale. Use these, or a `layout` role below; never a raw
 *  number. Mirrored as --space-* in web/src/styles.css. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Layout roles: the same value everywhere a role appears, so screens line
 *  up. Mirrored as --gutter, --section… in web/src/styles.css. */
export const layout = {
  /** Left/right page padding. */
  gutter: 20,
  /** Between the sections of a page. */
  section: 40,
  /** Top/bottom padding of a list row; rows have no gap between them. */
  rowY: 14,
  /** Portrait, date badge or art at the start of a row. */
  lead: 56,
  /** Between items in a list or a section (cards, rows). */
  block: 16,
  /** Top app bars and tab headers. */
  appBarHeight: 56,
  /** Bottom tab bar, before the safe-area inset. */
  tabBarHeight: 64,
  /** Inputs, selects. */
  controlHeight: 48,
  buttonHeight: 44,
  controlHeightSm: 40,
  /** Smallest tappable size (icon buttons, toggles). */
  hitTarget: 44,
  /** Space after the last item of a scrolling page. */
  scrollEnd: 40,
} as const;

/** Border widths: hairline for every divider and outline, strong for a
 *  selected or emphasised outline. */
export const border = {
  hairline: 1,
  strong: 2,
} as const;

/** Inter, one family per weight: Android ignores `fontWeight` on custom
 *  fonts, so the weight has to be chosen by family name. Loaded in
 *  app/_layout.tsx; `Txt` picks the family from the style's weight. */
export const fonts = {
  "400": "Inter_400Regular",
  "500": "Inter_500Medium",
  "600": "Inter_600SemiBold",
  "700": "Inter_700Bold",
  "800": "Inter_800ExtraBold",
} as const;

export function fontFor(weight: string | number | undefined): string {
  const w = String(weight ?? "400");
  if (w === "bold") return fonts["700"];
  return fonts[w as keyof typeof fonts] ?? (Number(w) >= 700 ? fonts["700"] : fonts["400"]);
}

/** Type ramp (Inter), shared with web/src/styles.css. One role per step:
 *  display  hero figures         title   the page's one title
 *  heading  section titles       subheading  card titles, names
 *  body     running text         label   metadata, list secondary lines
 *  caption  hints, helper text   micro   chips, badges, overlines only */
export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "700", letterSpacing: -0.6 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: "700", letterSpacing: -0.5 },
  heading: { fontSize: 19, lineHeight: 26, fontWeight: "700", letterSpacing: -0.2 },
  subheading: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  label: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "600" },
} as const;

export const shadow = {
  card: {
    shadowColor: "#131b2e",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowColor: "#131b2e",
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

/* Chart tokens. The two-series pair below passes all six checks of the dataviz
   validator against the #faf8ff surface (CVD ΔE 22.2 protan, normal-vision 26.2,
   both inside the lightness band, both ≥3:1 contrast). The obvious picks from
   the M3 scheme do NOT pass: primary #003e80 is outside the lightness band, and
   primary↔tertiary is ΔE 12.0 in normal vision — indistinguishable. Re-run
   scripts/validate_palette.js before changing these. */
export const chart = {
  /** Single-series magnitude (weekly revenue bars). */
  sequential: "#295ea8",
  /** Fixed categorical order — assign by entity, never by rank, never cycled. */
  categorical: ["#295ea8", "#a04100"],
  grid: colors.outlineVariant,
  axis: colors.onSurfaceVariant,
} as const;
