/* The app's UI kit. Mirrors web/src/components/ui.tsx: the same parts with
 * the same names, so a screen reads the same on the phone and on the web.
 *
 * There is no card. A page is titled sections of plain rows on one surface;
 * space groups things, not boxes or lines. */

import { createContext, useContext, useState } from "react";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch as NativeSwitch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dayParts } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { border, colors, fontFor, layout, radius, scrim, spacing, type as t } from "@/lib/theme";

export type IconName = keyof typeof MaterialIcons.glyphMap;

/** Decorative unless `label` is given. */
export function Icon({
  name,
  size = 22,
  color = colors.onSurface,
  style,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  label?: string;
}) {
  return (
    <MaterialIcons
      name={name}
      size={size}
      color={color}
      style={style}
      accessible={Boolean(label)}
      accessibilityLabel={label}
      importantForAccessibility={label ? "yes" : "no"}
    />
  );
}

/* ---------- Text ---------- */

/** Resolves the Inter family for a style's weight (see `fonts` in theme). */
export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  return { ...flat, fontFamily: flat.fontFamily ?? fontFor(flat.fontWeight) };
}

type TxtProps = {
  children: React.ReactNode;
  variant?: keyof typeof t;
  color?: string;
  /** Secondary ink. */
  muted?: boolean;
  bold?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
};

/** Titles and headings are announced as headings. */
const HEADINGS = new Set(["display", "title", "heading"]);

export function Txt({ children, variant = "body", color, muted, bold, center, style, numberOfLines }: TxtProps) {
  return (
    <Text
      numberOfLines={numberOfLines}
      accessibilityRole={HEADINGS.has(variant) ? "header" : undefined}
      style={withFont([
        t[variant] as TextStyle,
        { color: color ?? (muted ? colors.onSurfaceVariant : colors.onSurface) },
        bold && { fontWeight: "700" },
        center && { textAlign: "center" },
        style,
      ])}
    >
      {children}
    </Text>
  );
}

/* ---------- Actions ---------- */

/** Set at the end of a flow, where the actions sit in the middle. */
const CenterActions = createContext(false);

type BtnProps = {
  label: string;
  icon?: IconName;
  /** filled: the page's main action, one per view. text: everything else.
   *  danger: the confirming button of something that cannot be undone. */
  variant?: "filled" | "text" | "danger";
  /** Colour of a text action. */
  tone?: "primary" | "quiet" | "danger" | "onDark";
  full?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  to?: Href;
  style?: StyleProp<ViewStyle>;
};

const TEXT_TONES = {
  primary: colors.primary,
  quiet: colors.onSurfaceVariant,
  danger: colors.error,
  onDark: colors.primaryFixedDim,
};

export function Button({ label, icon, variant = "filled", tone = "primary", full, busy, disabled, onPress, to, style }: BtnProps) {
  const router = useRouter();
  const off = Boolean(disabled || busy);
  const centred = useContext(CenterActions);
  const fg = variant === "filled" ? colors.onPrimary : variant === "danger" ? colors.error : TEXT_TONES[tone];
  return (
    <Pressable
      disabled={off}
      onPress={to ? () => router.push(to) : onPress}
      accessibilityRole={to ? "link" : "button"}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      style={({ pressed }) => [
        s.btn,
        variant === "text" ? s.btnText : s.btnSolid,
        variant === "filled" && { backgroundColor: colors.primary },
        variant === "danger" && { borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainerLowest },
        { alignSelf: full ? "stretch" : centred ? "center" : "flex-start" },
        disabled && s.off,
        pressed && s.pressed,
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={withFont([t.subheading as TextStyle, { color: fg }])}>{label}</Text>
    </Pressable>
  );
}

/** An icon on its own; `label` says what it does. */
export function IconButton({
  name,
  label,
  onPress,
  color = colors.onSurface,
  size = 22,
  selected,
  disabled,
  dot,
  style,
}: {
  name: IconName;
  label: string;
  onPress?: () => void;
  color?: string;
  size?: number;
  selected?: boolean;
  disabled?: boolean;
  /** Something new behind it. */
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected }}
      style={({ pressed }) => [s.iconBtn, disabled && s.off, pressed && s.pressed, style]}
    >
      <Icon name={name} size={size} color={color} />
      {dot ? <View style={s.iconDot} /> : null}
    </Pressable>
  );
}

/** A filter or a pickable tag; nothing else is a chip. */
export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      hitSlop={6}
      style={({ pressed }) => [s.chip, selected && { backgroundColor: colors.primary }, pressed && s.pressed]}
    >
      <Text style={withFont([t.label as TextStyle, { fontWeight: "500", color: selected ? colors.onPrimary : colors.onSurfaceVariant }])}>{label}</Text>
    </Pressable>
  );
}

/* ---------- Lists and sections ---------- */

/** One list row: [lead] title / meta [trailing]. With `to` or `onPress` the
 *  whole row is the target and gets a chevron. */
export function Row({
  lead,
  title,
  meta,
  trailing,
  to,
  onPress,
}: {
  lead?: React.ReactNode;
  title: React.ReactNode;
  /** One or two short lines under the title. */
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  to?: Href;
  onPress?: () => void;
}) {
  const router = useRouter();
  const press = to ? () => router.push(to) : onPress;
  const body = (
    <>
      {lead}
      <View style={s.rowText}>
        {typeof title === "string" ? <Txt variant="subheading">{title}</Txt> : title}
        {typeof meta === "string" ? (
          <Txt variant="label" muted>
            {meta}
          </Txt>
        ) : (
          meta
        )}
      </View>
      {trailing ? <View>{trailing}</View> : press ? <Chevron /> : null}
    </>
  );
  if (!press) return <View style={s.row}>{body}</View>;
  return (
    <Pressable onPress={press} accessibilityRole={to ? "link" : "button"} style={({ pressed }) => [s.row, pressed && s.rowPressed]}>
      {body}
    </Pressable>
  );
}

export const Chevron = () => <Icon name="chevron-right" size={20} color={colors.outline} />;

/** A titled part of a page. `action` is a text action, never decoration. */
export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View>
      <View style={s.sectionHeader}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>
          {title}
        </Txt>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Something to notice now. One per page at most. */
export function Callout({ icon, tone = "neutral", children, action }: { icon: IconName; tone?: "neutral" | "good" | "error"; children: React.ReactNode; action?: React.ReactNode }) {
  const [bg, fg] =
    tone === "good" ? [colors.tertiarySoft, colors.tertiary] : tone === "error" ? [colors.errorContainer, colors.onErrorContainer] : [colors.surfaceContainer, colors.onSurface];
  return (
    <View style={[s.callout, { backgroundColor: bg }]} accessibilityRole={tone === "error" ? "alert" : undefined} accessibilityLiveRegion="polite">
      <Icon name={icon} size={20} color={fg} />
      <Txt variant="label" color={fg} style={{ flex: 1 }}>
        {children}
      </Txt>
      {action}
    </View>
  );
}

/** A state worth saying, as text with a dot. Say nothing for the normal one. */
export function Status({ label, tone = "good" }: { label: string; tone?: "good" | "soon" | "error" | "neutral" }) {
  const [dot, fg] = {
    good: [colors.tertiary, colors.tertiary],
    soon: [colors.secondaryContainer, colors.onSurface],
    error: [colors.error, colors.error],
    neutral: [colors.onSurfaceVariant, colors.onSurfaceVariant],
  }[tone];
  return (
    <View style={s.status}>
      <View style={[s.statusDot, { backgroundColor: dot }]} />
      <Txt variant="label" color={fg} style={{ fontWeight: "600" }}>
        {label}
      </Txt>
    </View>
  );
}

export function Empty({ icon, children, action }: { icon: IconName; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <View style={s.empty}>
      <Icon name={icon} size={30} color={colors.onSurfaceVariant} />
      <Txt variant="label" muted center>
        {children}
      </Txt>
      {action}
    </View>
  );
}

/** Label on the left, value on the right. */
export function Facts({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={{ gap: spacing.md }}>
      {items.map((f) => (
        <View key={f.label} style={s.fact}>
          <Txt variant="label" muted>
            {f.label}
          </Txt>
          <Txt variant="label" style={{ fontWeight: "600", flexShrink: 1, textAlign: "right" }}>
            {f.value}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/* ---------- People, dates, figures ---------- */

export function Avatar({ name, size = 48, uri }: { name: string; size?: number; /** Falls back to initials if absent or it fails to load. */ uri?: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  // The initials stay underneath, so a slow image never leaves a blank circle.
  return (
    <View style={[s.avatar, shape]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Text style={withFont({ color: colors.onPrimary, fontWeight: "700", fontSize: size * 0.34 })}>{initials || "?"}</Text>
      {uri && !failed ? <Image source={{ uri }} onError={() => setFailed(true)} style={[s.avatarImage, shape]} /> : null}
    </View>
  );
}

/** A date at the start of a row: "FRI" over "25". */
export function DateBadge({ iso, strong }: { iso: string; strong?: boolean }) {
  const { locale } = useI18n();
  const { weekday, day } = dayParts(iso, locale);
  const fg = strong ? colors.onPrimary : colors.onSurface;
  return (
    <View style={[s.dateBadge, strong && { backgroundColor: colors.primary }]} importantForAccessibility="no-hide-descendants">
      <Txt variant="micro" color={fg} style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>
        {weekday}
      </Txt>
      <Text style={withFont([t.heading as TextStyle, { color: fg }])}>{day}</Text>
    </View>
  );
}

export function Rating({ value, count }: { value: number; count: number }) {
  return (
    <View style={s.rating}>
      <Icon name="star" size={15} color={colors.secondaryContainer} />
      <Txt variant="label" bold>
        {value.toFixed(2).replace(/\.00$/, ".0")}
      </Txt>
      <Txt variant="label" muted>
        ({count})
      </Txt>
    </View>
  );
}

/** Five stars, filled to the rating. */
export function Stars({ value }: { value: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessible accessibilityLabel={`${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= Math.round(value) ? "star" : "star-border"} size={15} color={colors.secondaryContainer} />
      ))}
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View style={s.track} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <View style={[s.fill, { width: `${pct}%` }]} />
    </View>
  );
}

/* ---------- Choosing and typing ---------- */

/** One option of a single choice (`multi`: of several). The picked one gets
 *  a soft ground, never a frame. */
export function Choice({
  title,
  meta,
  selected,
  onPress,
  trailing,
  multi,
  disabled,
}: {
  title: string;
  meta?: string;
  selected: boolean;
  onPress: () => void;
  trailing?: React.ReactNode;
  multi?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
      style={({ pressed }) => [s.choice, pressed && { backgroundColor: colors.surfaceContainerLow }, selected && { backgroundColor: colors.primaryFixed }]}
    >
      <View style={[s.radio, multi && { borderRadius: radius.xs }, selected && { borderColor: colors.primary }, multi && selected && { backgroundColor: colors.primary }]}>
        {selected ? multi ? <Icon name="check" size={16} color={colors.onPrimary} /> : <View style={s.radioDot} /> : null}
      </View>
      <View style={s.rowText}>
        <Txt variant="subheading">{title}</Txt>
        {meta ? (
          <Txt variant="label" muted>
            {meta}
          </Txt>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

/** Days across the top of a picker or an agenda. */
export function DayTile({ iso, selected, onPress, dot, style }: { iso: string; selected: boolean; onPress: () => void; /** busy: lessons that day. open: free slots only. */ dot?: "busy" | "open" | "none"; style?: StyleProp<ViewStyle> }) {
  const { locale } = useI18n();
  const { weekday, day } = dayParts(iso, locale);
  const fg = selected ? colors.onPrimary : colors.onSurface;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${weekday} ${day}`}
      accessibilityState={{ selected }}
      style={({ pressed }) => [s.day, selected && { backgroundColor: colors.primary }, pressed && s.pressed, style]}
    >
      <Txt variant="micro" color={selected ? colors.onPrimary : colors.onSurfaceVariant}>
        {weekday}
      </Txt>
      <Text style={withFont([t.heading as TextStyle, { color: fg }])}>{day}</Text>
      {dot ? (
        <View
          style={[
            s.dayDot,
            dot === "busy" && { backgroundColor: selected ? colors.onPrimary : colors.tertiary },
            dot === "open" && { borderWidth: 1.5, borderColor: selected ? colors.onPrimary : colors.outline },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

/** A time to pick. */
export function SlotPill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [s.slot, selected && { backgroundColor: colors.primary }, pressed && s.pressed]}
    >
      <Txt variant="label" color={selected ? colors.onPrimary : colors.onSurface} style={{ fontWeight: "500" }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** A labelled text input. Every other TextInput prop passes through. */
export function Field({ label, hint, error, multiline, style, ...rest }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <Txt variant="label" style={{ fontWeight: "500" }}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.outline}
        multiline={multiline}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={withFont([s.input, multiline && s.textarea, focused && s.inputFocus, error ? { borderColor: colors.error } : null, style])}
      />
      {error ? (
        <Txt variant="label" color={colors.error}>
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="label" muted>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

export type Option<T extends string | number> = { value: T; label: string; group?: string };

/** A field that opens a list to choose from. */
export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder,
  hideLabel,
  style,
}: {
  label: string;
  value: T | null;
  options: Option<T>[];
  onChange: (v: T) => void;
  placeholder?: string;
  hideLabel?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const picked = options.find((o) => o.value === value);
  return (
    <View style={[s.field, style]}>
      {hideLabel ? null : (
        <Txt variant="label" style={{ fontWeight: "500" }}>
          {label}
        </Txt>
      )}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}${picked ? `, ${picked.label}` : ""}`}
        style={({ pressed }) => [s.input, s.select, pressed && s.pressed]}
      >
        <Txt numberOfLines={1} color={picked ? colors.onSurface : colors.onSurfaceVariant} style={{ flex: 1 }}>
          {picked?.label ?? placeholder ?? ""}
        </Txt>
        <Icon name="expand-more" size={20} color={colors.onSurfaceVariant} />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        {options.map((o, i) => (
          <View key={String(o.value)}>
            {o.group && o.group !== options[i - 1]?.group ? (
              <Txt variant="label" muted style={{ marginTop: i ? spacing.lg : 0, marginBottom: spacing.xs }}>
                {o.group}
              </Txt>
            ) : null}
            <Choice
              title={o.label}
              selected={o.value === value}
              onPress={() => {
                setOpen(false);
                onChange(o.value);
              }}
            />
          </View>
        ))}
      </Sheet>
    </View>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <NativeSwitch
      value={checked}
      onValueChange={onChange}
      disabled={disabled}
      accessibilityLabel={label}
      trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }}
      thumbColor={colors.surfaceContainerLowest}
      ios_backgroundColor={colors.surfaceContainerHighest}
      // react-native-web paints the "on" thumb with its own colour otherwise.
      {...(Platform.OS === "web" ? { activeThumbColor: colors.surfaceContainerLowest } : null)}
    />
  );
}

/** A setting: what it is, a hint, and its switch. */
export function SwitchRow({ title, hint, checked, onChange, disabled }: { title: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={s.row}>
      <View style={s.rowText}>
        <Txt variant="subheading">{title}</Txt>
        {hint ? (
          <Txt variant="label" muted>
            {hint}
          </Txt>
        ) : null}
      </View>
      <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </View>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.errorNote} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Icon name="error-outline" size={16} color={colors.error} style={{ marginTop: 1 }} />
      <Txt variant="label" color={colors.error} style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

/* ---------- Over the page ---------- */

/** A list or a short form that slides up over the page. */
export function Sheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t: tr } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.sheetRoot} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("common", "close")} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
          <View style={s.sheetHead}>
            <Txt variant="heading" style={{ flex: 1 }}>
              {title}
            </Txt>
            <IconButton name="close" label={tr("common", "close")} onPress={onClose} style={{ marginRight: -spacing.md }} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetBody}>
            {children}
          </ScrollView>
          {footer ? <View style={s.sheetFoot}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Asks before something that cannot be taken back. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirm,
  keep,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirm: string;
  keep: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.dialogRoot}>
        <View style={s.dialog} accessibilityViewIsModal>
          <Txt variant="heading">{title}</Txt>
          <Txt muted>{body}</Txt>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <View style={s.dialogActions}>
            <Button variant="text" tone="quiet" label={keep} onPress={onClose} />
            <Button variant="danger" busy={busy} label={confirm} onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* ---------- The end of a flow ---------- */

export function Success({ icon, tone = "tertiary", title, body, children }: { icon: IconName; tone?: "tertiary" | "primary" | "error"; title: string; body?: string; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.success, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={[s.successIcon, { backgroundColor: colors[tone] }]}>
        <Icon name={icon} size={38} color={colors.onPrimary} />
      </View>
      <Txt variant="title" center>
        {title}
      </Txt>
      {body ? (
        <Txt muted center>
          {body}
        </Txt>
      ) : null}
      <CenterActions.Provider value>
        <View style={s.successActions}>{children}</View>
      </CenterActions.Provider>
    </View>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.75 },
  off: { opacity: 0.4 },

  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: layout.buttonHeight },
  btnSolid: { paddingHorizontal: spacing.xl, borderRadius: radius.pill, borderWidth: border.hairline, borderColor: "transparent" },
  btnText: { justifyContent: "flex-start" },
  iconBtn: { width: layout.hitTarget, height: layout.hitTarget, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  iconDot: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.error,
  },
  chip: { minHeight: 32, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer },

  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: layout.rowY, minHeight: layout.lead },
  // The pressed ground reaches past the text, so the text stays on the margin.
  rowPressed: { backgroundColor: colors.surfaceContainerLow, marginHorizontal: -spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md },
  rowText: { flex: 1, gap: spacing.xxs },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, minHeight: 34, marginBottom: spacing.xs },
  callout: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.md },
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxl },
  fact: { flexDirection: "row", justifyContent: "space-between", gap: spacing.lg },

  avatar: { backgroundColor: colors.primaryContainer, alignItems: "center", justifyContent: "center" },
  avatarImage: { position: "absolute", top: 0, left: 0 },
  dateBadge: { width: layout.lead, height: layout.lead, borderRadius: radius.md, backgroundColor: colors.surfaceContainer, alignItems: "center", justifyContent: "center" },
  rating: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceContainerHigh, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },

  choice: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: border.strong, borderColor: colors.outline, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  day: { width: 56, minHeight: 64, alignItems: "center", justifyContent: "center", gap: spacing.xxs, borderRadius: radius.md },
  dayDot: { width: 6, height: 6, borderRadius: 3 },
  slot: { minWidth: 80, minHeight: layout.hitTarget, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.surfaceContainer },

  field: { gap: 6 },
  input: {
    minHeight: layout.controlHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: border.hairline,
    borderColor: colors.outline,
    backgroundColor: colors.surfaceContainerLowest,
    color: colors.onSurface,
    fontSize: t.body.fontSize,
  },
  inputFocus: { borderColor: colors.primary, ...(Platform.OS === "web" ? { outlineStyle: "none" as never } : null) },
  textarea: { minHeight: 104, paddingVertical: spacing.md, textAlignVertical: "top", lineHeight: t.body.lineHeight },
  select: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  errorNote: { flexDirection: "row", gap: spacing.sm },

  sheetRoot: { flex: 1, justifyContent: "flex-end", backgroundColor: scrim },
  sheet: { maxHeight: "85%", width: "100%", maxWidth: 640, alignSelf: "center", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  sheetHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: layout.gutter, paddingTop: spacing.md },
  sheetBody: { paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  sheetFoot: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  dialogRoot: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, backgroundColor: scrim },
  dialog: { width: "100%", maxWidth: 420, gap: spacing.md, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surface },
  dialogActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", columnGap: spacing.xl, rowGap: spacing.sm, marginTop: spacing.md },

  success: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, paddingHorizontal: spacing.xl, backgroundColor: colors.surface },
  successIcon: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  successActions: { alignSelf: "stretch", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
});
