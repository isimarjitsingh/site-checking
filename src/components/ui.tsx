import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  KeyboardTypeOptions,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, shadow, spacing, type } from '../theme';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/* ------------------------------- Screen -------------------------------- */

export function Screen({
  children,
  scroll = true,
  padded = true,
  background = colors.canvas,
  contentStyle,
  edges = ['left', 'right'],
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  background?: string;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  const body = (
    <View style={[padded && styles.padded, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: background }]} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

/* -------------------------------- AppBar -------------------------------- */

export function AppBar({
  title,
  subtitle,
  onBack,
  right,
  dark = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <SafeAreaView
      edges={['top']}
      style={{ backgroundColor: dark ? colors.navy : colors.surface }}
    >
      <View style={[styles.appBar, dark && { borderBottomColor: colors.navyLine }]}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={12}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <MaterialCommunityIcons
              name="chevron-left"
              size={26}
              color={dark ? colors.inkInverse : colors.ink}
            />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, marginLeft: onBack ? 4 : 0 }}>
          <Text
            numberOfLines={1}
            style={[type.h2, { color: dark ? colors.inkInverse : colors.ink }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[type.small, { color: dark ? '#9FB0C7' : colors.ink3, marginTop: 1 }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </SafeAreaView>
  );
}

/* -------------------------------- Button -------------------------------- */

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'outline' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  loading = false,
  disabled = false,
  full = true,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.navy, fg: colors.inkInverse },
    accent: { bg: colors.accent, fg: colors.navy },
    secondary: { bg: colors.surfaceAlt, fg: colors.ink },
    outline: { bg: 'transparent', fg: colors.ink, border: colors.lineStrong },
    ghost: { bg: 'transparent', fg: colors.ink2 },
    danger: { bg: colors.danger, fg: colors.inkInverse },
  };
  const p = palette[variant];
  const heights = { sm: 38, md: 44, lg: 52 };
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          height: heights[size],
          backgroundColor: p.bg,
          borderColor: p.border ?? 'transparent',
          borderWidth: p.border ? 1 : 0,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
          paddingHorizontal: size === 'sm' ? 14 : 20,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} size="small" />
      ) : (
        <>
          {icon ? (
            <MaterialCommunityIcons
              name={icon}
              size={size === 'sm' ? 16 : 19}
              color={p.fg}
              style={{ marginRight: 8 }}
            />
          ) : null}
          <Text
            style={{
              color: p.fg,
              fontSize: size === 'sm' ? 13 : 15,
              fontWeight: '600',
              letterSpacing: 0.1,
            }}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/* --------------------------------- Card --------------------------------- */

export function Card({
  children,
  style,
  onPress,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
}) {
  const content = (
    <View style={[styles.card, padded && { padding: spacing.lg }, style]}>{children}</View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
      {content}
    </Pressable>
  );
}

/* -------------------------------- Badge --------------------------------- */

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

const toneMap: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.neutralSoft, fg: colors.ink2 },
  info: { bg: colors.infoSoft, fg: colors.info },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  accent: { bg: colors.accentSoft, fg: colors.accentInk },
};

export function Badge({
  label,
  tone = 'neutral',
  dot = false,
}: {
  label: string;
  tone?: Tone;
  dot?: boolean;
}) {
  const t = toneMap[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {dot ? <View style={[styles.badgeDot, { backgroundColor: t.fg }]} /> : null}
      <Text style={[type.caption, { color: t.fg, letterSpacing: 0.3 }]}>{label}</Text>
    </View>
  );
}

/* --------------------------------- Chip --------------------------------- */

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.navy : colors.surface,
          borderColor: selected ? colors.navy : colors.lineStrong,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={15}
          color={selected ? colors.inkInverse : colors.ink3}
          style={{ marginRight: 6 }}
        />
      ) : null}
      <Text style={[type.smallStrong, { color: selected ? colors.inkInverse : colors.ink2 }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/* ------------------------------- Segmented ------------------------------ */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.segment, active && styles.segmentActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text
              numberOfLines={1}
              style={[type.smallStrong, { color: active ? colors.ink : colors.ink3 }]}
            >
              {option.label}
              {option.badge ? ` ${option.badge}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* -------------------------------- Input --------------------------------- */

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  secure = false,
  multiline = false,
  keyboardType,
  autoCapitalize = 'sentences',
  icon,
  maxLength,
  editable = true,
  required = false,
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  secure?: boolean;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  icon?: IconName;
  maxLength?: number;
  editable?: boolean;
  required?: boolean;
}) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? (
        <Text style={styles.fieldLabel}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          {
            borderColor: error ? colors.danger : focused ? colors.navy : colors.line,
            backgroundColor: editable ? colors.surface : colors.surfaceAlt,
            alignItems: multiline ? 'flex-start' : 'center',
            paddingVertical: multiline ? 12 : 0,
          },
        ]}
      >
        {icon ? (
          <MaterialCommunityIcons
            name={icon}
            size={18}
            color={colors.ink3}
            style={{ marginRight: 10 }}
          />
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.ink3}
          secureTextEntry={secure}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            multiline && { height: 96, textAlignVertical: 'top', paddingTop: 2 },
          ]}
        />
      </View>
      {error ? (
        <Text style={[type.small, { color: colors.danger, marginTop: 6 }]}>{error}</Text>
      ) : hint ? (
        <Text style={[type.small, { color: colors.ink3, marginTop: 6 }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/* ----------------------------- SectionHeader ---------------------------- */

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={[type.h3, { color: colors.ink }]}>{title}</Text>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[type.smallStrong, { color: colors.info }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* --------------------------------- Row ---------------------------------- */

export function Row({
  icon,
  title,
  subtitle,
  value,
  onPress,
  right,
  tone,
  last = false,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  tone?: string;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
        pressed && { backgroundColor: colors.surfaceAlt },
      ]}
    >
      {icon ? (
        <View style={[styles.rowIcon, tone ? { backgroundColor: `${tone}14` } : null]}>
          <MaterialCommunityIcons name={icon} size={19} color={tone ?? colors.ink2} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[type.bodyStrong, { color: colors.ink }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[type.smallStrong, { color: colors.ink2, marginLeft: 8 }]}>{value}</Text>
      ) : null}
      {right ?? null}
      {onPress ? (
        <MaterialCommunityIcons
          name="chevron-right"
          size={20}
          color={colors.ink3}
          style={{ marginLeft: 6 }}
        />
      ) : null}
    </Pressable>
  );
}

/* -------------------------------- Stat ---------------------------------- */

export function Stat({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: string;
  hint?: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={[type.h1, { color: tone ?? colors.ink, fontSize: 24 }]}>{value}</Text>
      <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]} numberOfLines={1}>
        {label}
      </Text>
      {hint ? (
        <Text style={[type.caption, { color: colors.ink3, marginTop: 4 }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/* ------------------------------ EmptyState ------------------------------ */

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name={icon} size={26} color={colors.ink3} />
      </View>
      <Text style={[type.bodyStrong, { color: colors.ink, marginTop: 12 }]}>{title}</Text>
      <Text
        style={[type.small, { color: colors.ink3, textAlign: 'center', marginTop: 4, maxWidth: 280 }]}
      >
        {message}
      </Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: 16, minWidth: 180 }}>
          <Button label={actionLabel} onPress={onAction} variant="secondary" size="md" icon="plus" />
        </View>
      ) : null}
    </View>
  );
}

/* -------------------------------- Avatar -------------------------------- */

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const parts = name.split(' ').filter(Boolean);
  const initials = (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.navySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: colors.inkInverse, fontWeight: '700', fontSize: size * 0.36 }}>
        {initials.toUpperCase()}
      </Text>
    </View>
  );
}

/* ------------------------------- Progress ------------------------------- */

export function ProgressBar({
  ratio,
  tone = colors.accent,
  height = 6,
}: {
  ratio: number;
  tone?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <View style={[styles.progressTrack, { height }]}>
      <View
        style={{ width: `${clamped * 100}%`, height, borderRadius: height / 2, backgroundColor: tone }}
      />
    </View>
  );
}

/* -------------------------------- Sheet --------------------------------- */

export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetWrap}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={[type.h2, { color: colors.ink }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <MaterialCommunityIcons name="close" size={22} color={colors.ink3} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={{ paddingBottom: spacing.xl }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/* ------------------------------- Divider -------------------------------- */

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }, style]}
    />
  );
}

/* ------------------------------- Styles --------------------------------- */

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  padded: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },

  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: 'transparent',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },

  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadow.card,
  },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeDot: { width: 5, height: 5, borderRadius: 3, marginRight: 5 },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },

  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: colors.surface,
    ...shadow.card,
  },

  fieldLabel: {
    ...type.smallStrong,
    color: colors.ink2,
    marginBottom: 7,
    letterSpacing: 0.1,
  },
  inputWrap: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    minHeight: 50,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 13,
    fontWeight: '500',
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  stat: { flex: 1 },

  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },

  progressTrack: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 99,
    overflow: 'hidden',
  },

  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(11,27,51,0.45)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    maxHeight: '88%',
    ...shadow.floating,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    marginTop: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
  },
});
