// =====================================================================
// HomeDrive UI kit — every screen is built from these pieces.
// =====================================================================
import React, { useEffect, useRef, useState, useCallback, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Modal,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Vibration,
  Animated,
  StatusBar as RNStatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import NetInfo from '@react-native-community/netinfo';
import { create } from 'zustand';
import { createAudioPlayer, setAudioModeAsync, useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import { useTheme } from './theme';
import { useT } from './i18n';
import { pickImage, fileToBase64, base64ToTempFile, avgRating, money, MIN } from './services';

export const Icon = MaterialCommunityIcons;
const URDU_RE = /[؀-ۿ]/;

function flatText(children) {
  if (children == null || children === false) return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(flatText).join('');
  return '';
}

// ---------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------
export const Txt = memo(function Txt({ children, size = 'm', color, bold, semi, center, style, numberOfLines, sub, muted, onPress, selectable }) {
  const th = useTheme();
  const { align } = useT();
  const fs = th.font[size] || size;
  const str = flatText(children);
  const urdu = URDU_RE.test(str);
  const c = color || (sub ? th.colors.sub : muted ? th.colors.muted : th.colors.text);
  return (
    <Text
      onPress={onPress}
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[
        {
          color: c,
          fontSize: fs,
          textAlign: center ? 'center' : urdu || align === 'right' ? 'right' : 'left',
          fontWeight: urdu ? 'normal' : bold ? '700' : semi ? '600' : '400',
        },
        urdu && { fontFamily: bold || semi ? 'UrduBold' : 'Urdu', lineHeight: Math.round(fs * 1.95), writingDirection: 'rtl' },
        style,
      ]}
    >
      {children}
    </Text>
  );
});

// ---------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------
export function Screen({ children, scroll = true, padded = true, style, contentStyle, edges = ['top', 'bottom'], refreshControl, keyboard = true, footer }) {
  const th = useTheme();
  const inner = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      contentContainerStyle={[padded && { padding: th.space.l }, { paddingBottom: 40 }, contentStyle]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && { padding: th.space.l }, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: th.colors.bg }, style]}>
      <RNStatusBar barStyle={th.dark ? 'light-content' : 'dark-content'} backgroundColor={th.colors.bg} />
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {inner}
          {footer}
        </KeyboardAvoidingView>
      ) : (
        <>
          {inner}
          {footer}
        </>
      )}
    </SafeAreaView>
  );
}

export function Row({ children, style, gap = 8, center = true, between, wrap }) {
  const { row } = useT();
  return (
    <View
      style={[
        { flexDirection: row, gap, alignItems: center ? 'center' : 'flex-start' },
        between && { justifyContent: 'space-between' },
        wrap && { flexWrap: 'wrap' },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export const Gap = ({ h = 12, w }) => <View style={{ height: w ? undefined : h, width: w }} />;

export function Divider({ style }) {
  const th = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: th.colors.border, marginVertical: 8 }, style]} />;
}

export function Card({ children, style, onPress, padded = true, elevated = true }) {
  const th = useTheme();
  const st = [
    {
      backgroundColor: th.colors.card,
      borderRadius: th.radius.l,
      padding: padded ? th.space.l : 0,
      borderWidth: th.dark ? StyleSheet.hairlineWidth : 0,
      borderColor: th.colors.border,
    },
    elevated && !th.dark && {
      shadowColor: th.colors.shadow,
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    style,
  ];
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [st, pressed && { opacity: 0.85, transform: [{ scale: 0.995 }] }]}>
        {children}
      </Pressable>
    );
  return <View style={st}>{children}</View>;
}

export function Header({ title, onBack, right, subtitle, large }) {
  const th = useTheme();
  const { row, isUr } = useT();
  return (
    <View style={{ flexDirection: row, alignItems: 'center', paddingHorizontal: th.space.l, paddingVertical: th.space.m, gap: 8, backgroundColor: th.colors.bg }}>
      {onBack ? (
        <Pressable hitSlop={12} onPress={onBack} style={{ padding: 4 }} accessibilityLabel="Back">
          <Icon name={isUr ? 'arrow-right' : 'arrow-left'} size={24} color={th.colors.text} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt size={large ? 'xxl' : 'xl'} bold numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt size="s" sub numberOfLines={1}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({ children, right, style }) {
  return (
    <Row between style={[{ marginTop: 18, marginBottom: 8 }, style]}>
      <Txt size="l" bold>
        {children}
      </Txt>
      {right}
    </Row>
  );
}

// ---------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------
export function Btn({ title, onPress, variant = 'primary', icon, loading, disabled, small, style, full = true, color, haptic = true }) {
  const th = useTheme();
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => (mounted.current = false), []);
  const isLoading = loading || busy;
  const palette = {
    primary: { bg: color || th.colors.primary, fg: th.colors.onPrimary, border: 'transparent' },
    secondary: { bg: th.colors.primarySoft, fg: th.colors.primary, border: 'transparent' },
    outline: { bg: 'transparent', fg: color || th.colors.primary, border: color || th.colors.primary },
    ghost: { bg: 'transparent', fg: color || th.colors.primary, border: 'transparent' },
    danger: { bg: th.colors.danger, fg: '#fff', border: 'transparent' },
    success: { bg: th.colors.success, fg: '#fff', border: 'transparent' },
    dark: { bg: th.dark ? '#E2E8F0' : '#0F172A', fg: th.dark ? '#0F172A' : '#fff', border: 'transparent' },
  }[variant];
  const handle = async () => {
    if (isLoading || disabled || !onPress) return;
    if (haptic) Haptics.selectionAsync().catch(() => {});
    const r = onPress();
    if (r && typeof r.then === 'function') {
      setBusy(true);
      try {
        await r;
      } finally {
        if (mounted.current) setBusy(false);
      }
    }
  };
  return (
    <Pressable
      onPress={handle}
      disabled={disabled || isLoading}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          borderRadius: th.radius.m,
          paddingVertical: small ? 9 : 15,
          paddingHorizontal: small ? 14 : 18,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
          minHeight: small ? 38 : 52,
        },
        style,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 18 : 20} color={palette.fg} /> : null}
          <Txt color={palette.fg} bold size={small ? 's' : 'm'} center>
            {title}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function IconBtn({ name, onPress, color, bg, size = 22, style, badge, label }) {
  const th = useTheme();
  return (
    <Pressable
      hitSlop={8}
      onPress={onPress}
      accessibilityLabel={label || name}
      style={({ pressed }) => [
        { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: bg || th.colors.card2, opacity: pressed ? 0.7 : 1 },
        style,
      ]}
    >
      <Icon name={name} size={size} color={color || th.colors.text} />
      {badge ? (
        <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: th.colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
          <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------
export const Input = React.forwardRef(function Input(
  { label, value, onChangeText, placeholder, secure, error, icon, multiline, keyboardType, autoCapitalize = 'sentences', maxLength, style, right, hint, editable = true, onSubmitEditing, returnKeyType, autoComplete },
  ref,
) {
  const th = useTheme();
  const { t, align, row } = useT();
  const [show, setShow] = useState(false);
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      {label ? (
        <Txt size="s" semi style={{ marginBottom: 6 }} sub>
          {label}
        </Txt>
      ) : null}
      <View
        style={{
          flexDirection: row,
          alignItems: multiline ? 'flex-start' : 'center',
          backgroundColor: th.colors.input,
          borderRadius: th.radius.m,
          borderWidth: 1.5,
          borderColor: error ? th.colors.danger : focus ? th.colors.primary : 'transparent',
          paddingHorizontal: 12,
          minHeight: multiline ? 100 : 52,
        }}
      >
        {icon ? <Icon name={icon} size={20} color={th.colors.muted} style={{ marginTop: multiline ? 14 : 0 }} /> : null}
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={th.colors.muted}
          secureTextEntry={secure && !show}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
          editable={editable}
          autoComplete={autoComplete}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={{
            flex: 1,
            color: th.colors.text,
            fontSize: th.font.m,
            paddingVertical: multiline ? 12 : 10,
            paddingHorizontal: 8,
            textAlign: align,
            minHeight: multiline ? 96 : 48,
          }}
        />
        {secure ? (
          <Pressable hitSlop={10} onPress={() => setShow((s) => !s)} accessibilityLabel={t('Password')}>
            <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={th.colors.muted} />
          </Pressable>
        ) : null}
        {right}
      </View>
      {error ? (
        <Txt size="s" color={th.colors.danger} style={{ marginTop: 4 }}>
          {t(error)}
        </Txt>
      ) : hint ? (
        <Txt size="xs" muted style={{ marginTop: 4 }}>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
});

export function Checkbox({ checked, onChange, label, children }) {
  const th = useTheme();
  const { row } = useT();
  return (
    <Pressable onPress={() => onChange(!checked)} style={{ flexDirection: row, gap: 10, alignItems: 'flex-start', paddingVertical: 6 }} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: 2,
          borderColor: checked ? th.colors.primary : th.colors.muted,
          backgroundColor: checked ? th.colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 2,
        }}
      >
        {checked ? <Icon name="check" size={16} color="#fff" /> : null}
      </View>
      <View style={{ flex: 1 }}>{children || <Txt size="s">{label}</Txt>}</View>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon, small, color }) {
  const th = useTheme();
  const c = color || th.colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: small ? 10 : 14,
        paddingVertical: small ? 6 : 9,
        borderRadius: th.radius.pill,
        backgroundColor: selected ? c : th.colors.card2,
        borderWidth: 1,
        borderColor: selected ? c : th.colors.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? '#fff' : th.colors.sub} /> : null}
      <Txt size={small ? 'xs' : 's'} semi color={selected ? '#fff' : th.colors.text}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Segmented({ options, value, onChange }) {
  const th = useTheme();
  const { row } = useT();
  return (
    <View style={{ flexDirection: row, backgroundColor: th.colors.card2, borderRadius: th.radius.m, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, paddingVertical: 10, borderRadius: th.radius.s, alignItems: 'center', backgroundColor: sel ? th.colors.card : 'transparent', elevation: sel ? 1 : 0 }}
          >
            <Txt size="s" semi color={sel ? th.colors.primary : th.colors.sub} center>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({ value, onChange, step = 50, min = 50, max = 1000000, prefix = 'Rs' }) {
  const th = useTheme();
  const { row } = useT();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (v) => {
    const n = Math.max(min, Math.min(max, Math.round(Number(String(v).replace(/[^0-9]/g, '')) || 0)));
    onChange(n);
    setText(String(n));
  };
  const btn = (name, d) => (
    <Pressable onPress={() => commit((Number(value) || 0) + d)} hitSlop={8} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={26} color={th.colors.primary} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      {btn('minus', -step)}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: th.font.l, color: th.colors.sub, marginRight: 6 }}>{prefix}</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          onEndEditing={() => commit(text)}
          keyboardType="number-pad"
          style={{ fontSize: th.font.hero, fontWeight: '800', color: th.colors.text, minWidth: 80, textAlign: 'center', padding: 0 }}
          maxLength={7}
        />
      </View>
      {btn('plus', step)}
    </View>
  );
}

// ---------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------
export function Avatar({ uri, base64, name, size = 44 }) {
  const th = useTheme();
  const src = base64 ? `data:image/jpeg;base64,${base64}` : uri;
  const initials = String(name || '?')
    .split(' ')
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  if (src) return <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: th.colors.card2 }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: th.colors.primary, fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function Tag({ label, color, icon, solid }) {
  const th = useTheme();
  const c = color || th.colors.primary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: th.radius.pill, backgroundColor: solid ? c : `${c}1F`, alignSelf: 'flex-start' }}>
      {icon ? <Icon name={icon} size={13} color={solid ? '#fff' : c} /> : null}
      <Txt size="xs" semi color={solid ? '#fff' : c}>
        {label}
      </Txt>
    </View>
  );
}

export function StatusPill({ status, label }) {
  const th = useTheme();
  const { t } = useT();
  const map = {
    open: th.colors.info,
    accepted: th.colors.primary,
    onway: th.colors.primary,
    arrived: th.colors.primary,
    done: th.colors.warning,
    completed: th.colors.success,
    cancelled: th.colors.muted,
    disputed: th.colors.danger,
    pending: th.colors.warning,
    approved: th.colors.success,
    rejected: th.colors.danger,
    paid: th.colors.success,
  };
  return <Tag label={t(label || status)} color={map[status] || th.colors.sub} />;
}

export function Stars({ value = 0, size = 14, count }) {
  const v = Math.round(value * 2) / 2;
  return (
    <Row gap={2}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name={v >= i ? 'star' : v >= i - 0.5 ? 'star-half-full' : 'star-outline'} size={size} color="#F5A623" />
      ))}
      {count !== undefined ? (
        <Txt size="xs" sub style={{ marginLeft: 4 }}>
          {value ? value.toFixed(1) : '—'} ({count})
        </Txt>
      ) : null}
    </Row>
  );
}

export function RatingBadge({ profile }) {
  const r = avgRating(profile);
  return (
    <Row gap={3}>
      <Icon name="star" size={14} color="#F5A623" />
      <Txt size="s" semi>
        {r ? r.toFixed(1) : 'New'}
      </Txt>
      <Txt size="xs" muted>
        ({profile?.ratingCount || 0})
      </Txt>
    </Row>
  );
}

export function StarInput({ value, onChange, size = 40 }) {
  return (
    <Row gap={6} style={{ justifyContent: 'center' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable key={i} onPress={() => onChange(i)} hitSlop={6} accessibilityLabel={`${i} stars`}>
          <Icon name={value >= i ? 'star' : 'star-outline'} size={size} color="#F5A623" />
        </Pressable>
      ))}
    </Row>
  );
}

export function Money({ value, size = 'l', color, bold = true, prefix = 'Rs' }) {
  return (
    <Txt size={size} bold={bold} color={color}>
      {prefix} {money(value)}
    </Txt>
  );
}

export function KV({ k, v, bold, color }) {
  return (
    <Row between style={{ paddingVertical: 6 }}>
      <Txt sub size="s">
        {k}
      </Txt>
      <Txt size="s" bold={bold} color={color} style={{ flexShrink: 1, marginLeft: 12 }}>
        {v}
      </Txt>
    </Row>
  );
}

export function ListItem({ icon, title, subtitle, onPress, right, danger, iconColor, chevron = true }) {
  const th = useTheme();
  const { row, isUr } = useT();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ flexDirection: row, alignItems: 'center', gap: 14, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
      {icon ? (
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: danger ? `${th.colors.danger}18` : th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={danger ? th.colors.danger : iconColor || th.colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt semi color={danger ? th.colors.danger : undefined}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt size="s" sub numberOfLines={2}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
      {onPress && chevron && !right ? <Icon name={isUr ? 'chevron-left' : 'chevron-right'} size={22} color={th.colors.muted} /> : null}
    </Pressable>
  );
}

export function Empty({ icon = 'inbox-outline', title, text, action }) {
  const th = useTheme();
  const { t } = useT();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
        <Icon name={icon} size={40} color={th.colors.primary} />
      </View>
      <Txt size="l" bold center>
        {title || t('Nothing here yet')}
      </Txt>
      {text ? (
        <Txt sub center style={{ marginTop: 6 }}>
          {text}
        </Txt>
      ) : null}
      {action ? <View style={{ marginTop: 18, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function Skeleton({ h = 16, w = '100%', r = 8, style }) {
  const th = useTheme();
  const a = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: th.colors.card2, opacity: a }, style]} />;
}

export function SkeletonList({ n = 4 }) {
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: n }).map((_, i) => (
        <Card key={i}>
          <Skeleton h={18} w="60%" />
          <Gap h={10} />
          <Skeleton h={14} w="90%" />
          <Gap h={6} />
          <Skeleton h={14} w="40%" />
        </Card>
      ))}
    </View>
  );
}

export function Loading({ text }) {
  const th = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: th.colors.bg, padding: 24 }}>
      <ActivityIndicator size="large" color={th.colors.primary} />
      {text ? (
        <Txt sub style={{ marginTop: 12 }} center>
          {text}
        </Txt>
      ) : null}
    </View>
  );
}

export function Banner({ icon = 'information-outline', text, color, onPress, action }) {
  const th = useTheme();
  const c = color || th.colors.info;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: th.radius.m, backgroundColor: `${c}18`, borderWidth: 1, borderColor: `${c}40` }}>
      <Icon name={icon} size={20} color={c} />
      <View style={{ flex: 1 }}>
        <Txt size="s" color={th.colors.text}>
          {text}
        </Txt>
      </View>
      {action}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Toasts & dialogs (one host mounted in App.js)
// ---------------------------------------------------------------------
const useUi = create((set) => ({
  toast: null,
  dialog: null,
  sheet: null,
  set: (p) => set(p),
}));

let toastTimer = null;
export function toast(message, type = 'info') {
  clearTimeout(toastTimer);
  useUi.getState().set({ toast: { message, type, id: Date.now() } });
  toastTimer = setTimeout(() => useUi.getState().set({ toast: null }), 2800);
  if (type === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  if (type === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

// Promise-based dialog: const ok = await confirm('Title', 'Message')
export function dialog({ title, message, buttons = [{ text: 'OK', value: true }], input, inputPlaceholder, dismissable = true }) {
  return new Promise((resolve) => {
    useUi.getState().set({ dialog: { title, message, buttons, input, inputPlaceholder, dismissable, resolve } });
  });
}

export function confirm(title, message, { okText = 'Confirm', danger } = {}) {
  return dialog({
    title,
    message,
    buttons: [
      { text: 'Cancel', value: false, variant: 'ghost' },
      { text: okText, value: true, variant: danger ? 'danger' : 'primary' },
    ],
  });
}

export function prompt(title, message, placeholder, okText = 'Submit') {
  return dialog({
    title,
    message,
    input: true,
    inputPlaceholder: placeholder,
    buttons: [
      { text: 'Cancel', value: null, variant: 'ghost' },
      { text: okText, value: '__input__', variant: 'primary' },
    ],
  });
}

// Options sheet: const v = await choose('Title', [{label, value, icon}])
export function choose(title, options) {
  return new Promise((resolve) => useUi.getState().set({ sheet: { title, options, resolve } }));
}

export function UiHost() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const toastState = useUi((s) => s.toast);
  const dlg = useUi((s) => s.dialog);
  const sheet = useUi((s) => s.sheet);
  const [inputVal, setInputVal] = useState('');
  useEffect(() => setInputVal(''), [dlg]);
  const closeDialog = (value) => {
    const d = useUi.getState().dialog;
    useUi.getState().set({ dialog: null });
    d?.resolve(value === '__input__' ? inputVal : value);
  };
  const closeSheet = (value) => {
    const s = useUi.getState().sheet;
    useUi.getState().set({ sheet: null });
    s?.resolve(value);
  };
  const toastColor = { error: th.colors.danger, success: th.colors.success, info: th.dark ? '#334155' : '#0F172A' }[toastState?.type || 'info'];
  return (
    <>
      {toastState ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 24, alignItems: 'center', zIndex: 9999 }}>
          <View style={{ backgroundColor: toastColor, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, maxWidth: 520, elevation: 6 }}>
            <Txt color="#fff" semi center>
              {t(toastState.message)}
            </Txt>
          </View>
        </View>
      ) : null}
      <Modal visible={!!dlg} transparent animationType="fade" onRequestClose={() => dlg?.dismissable && closeDialog(dlg.buttons[0]?.value ?? false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: th.colors.overlay, justifyContent: 'center', padding: 24 }} onPress={() => dlg?.dismissable && closeDialog(dlg.buttons[0]?.value ?? false)}>
          <Pressable style={{ backgroundColor: th.colors.card, borderRadius: th.radius.xl, padding: 22 }} onPress={() => {}}>
            {dlg?.title ? (
              <Txt size="xl" bold style={{ marginBottom: 8 }}>
                {t(dlg.title)}
              </Txt>
            ) : null}
            {dlg?.message ? (
              <Txt sub style={{ marginBottom: 14 }}>
                {t(dlg.message)}
              </Txt>
            ) : null}
            {dlg?.input ? <Input value={inputVal} onChangeText={setInputVal} placeholder={t(dlg.inputPlaceholder || '')} multiline /> : null}
            <View style={{ gap: 8 }}>
              {(dlg?.buttons || []).slice().reverse().map((b, i) => (
                <Btn key={i} title={t(b.text)} variant={b.variant || 'primary'} onPress={() => closeDialog(b.value)} />
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={() => closeSheet(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: th.colors.overlay, justifyContent: 'flex-end' }} onPress={() => closeSheet(null)}>
          <Pressable style={{ backgroundColor: th.colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20 }} onPress={() => {}}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: th.colors.border, alignSelf: 'center', marginBottom: 14 }} />
            {sheet?.title ? (
              <Txt size="l" bold style={{ marginBottom: 8 }}>
                {t(sheet.title)}
              </Txt>
            ) : null}
            <ScrollView style={{ maxHeight: 460 }}>
              {(sheet?.options || []).map((o, i) => (
                <ListItem key={i} icon={o.icon} title={t(o.label)} subtitle={o.subtitle} danger={o.danger} onPress={() => closeSheet(o.value)} chevron={false} />
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

// Full-screen custom modal (used for alerts like "New job!")
export function Sheet({ visible, onClose, children, title, full }) {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: th.colors.overlay, justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={{ backgroundColor: th.colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: full ? '96%' : '88%', paddingBottom: insets.bottom + 12 }}
        >
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: th.colors.border, alignSelf: 'center', marginTop: 10 }} />
          {title ? (
            <Row between style={{ paddingHorizontal: 20, paddingTop: 12 }}>
              <Txt size="l" bold>
                {t(title)}
              </Txt>
              <IconBtn name="close" onPress={onClose} />
            </Row>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20 }}>
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Network status banner
// ---------------------------------------------------------------------
export function OfflineBanner() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [off, setOff] = useState(false);
  useEffect(
    () =>
      NetInfo.addEventListener((s) => {
        setOff(s.isConnected === false || s.isInternetReachable === false);
      }),
    [],
  );
  if (!off) return null;
  return (
    <View style={{ position: 'absolute', top: insets.top, left: 0, right: 0, backgroundColor: th.colors.warning, paddingVertical: 6, paddingHorizontal: 12, zIndex: 9998 }}>
      <Txt size="xs" semi color="#111" center>
        {t('You are offline. Changes will sync when internet returns.')}
      </Txt>
    </View>
  );
}

// ---------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------
export function B64Image({ data, style, onPress, resizeMode = 'cover' }) {
  const th = useTheme();
  const img = <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={[{ backgroundColor: th.colors.card2 }, style]} resizeMode={resizeMode} />;
  if (!onPress) return img;
  return <Pressable onPress={onPress}>{img}</Pressable>;
}

export function ImageViewer({ data, onClose }) {
  return (
    <Modal visible={!!data} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center' }}>
        {data ? <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        <Pressable onPress={onClose} style={{ position: 'absolute', top: 48, right: 20, padding: 10 }} hitSlop={12} accessibilityLabel="Close">
          <Icon name="close" size={30} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

// Picks & compresses photos; value = array of base64 strings
export function PhotoPicker({ value = [], onChange, max = 5, label }) {
  const th = useTheme();
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const add = async () => {
    const src = await choose(t('Add photo'), [
      { label: 'Camera', value: 'camera', icon: 'camera-outline' },
      { label: 'Gallery', value: 'library', icon: 'image-outline' },
    ]);
    if (!src) return;
    setBusy(true);
    try {
      const b64 = await pickImage(src);
      if (b64) onChange([...value, b64].slice(0, max));
    } catch (e) {
      toast(e.userMessage || 'Something went wrong. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      {label ? (
        <Txt size="s" semi sub style={{ marginBottom: 8 }}>
          {label} ({value.length}/{max})
        </Txt>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {value.map((b, i) => (
          <View key={i}>
            <B64Image data={b} style={{ width: 92, height: 92, borderRadius: 14 }} onPress={() => setView(b)} />
            <Pressable
              onPress={() => onChange(value.filter((_, j) => j !== i))}
              hitSlop={8}
              style={{ position: 'absolute', top: -6, right: -6, backgroundColor: th.colors.danger, borderRadius: 12, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close" size={16} color="#fff" />
            </Pressable>
          </View>
        ))}
        {value.length < max ? (
          <Pressable
            onPress={add}
            disabled={busy}
            style={{ width: 92, height: 92, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: th.colors.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: th.colors.primarySoft }}
          >
            {busy ? <ActivityIndicator color={th.colors.primary} /> : <Icon name="camera-plus-outline" size={30} color={th.colors.primary} />}
          </Pressable>
        ) : null}
      </ScrollView>
      <ImageViewer data={view} onClose={() => setView(null)} />
    </View>
  );
}

// Single image slot (e.g. CNIC front)
export function ImageSlot({ value, onChange, label, icon = 'card-account-details-outline', camera = true }) {
  const th = useTheme();
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const pickIt = async () => {
    const src = camera
      ? await choose(t(label), [
          { label: 'Camera', value: 'camera', icon: 'camera-outline' },
          { label: 'Gallery', value: 'library', icon: 'image-outline' },
        ])
      : 'library';
    if (!src) return;
    setBusy(true);
    try {
      const b64 = await pickImage(src);
      if (b64) onChange(b64);
    } catch (e) {
      toast(e.userMessage || 'Something went wrong. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable onPress={pickIt} disabled={busy} style={{ flex: 1, minHeight: 120, borderRadius: 16, borderWidth: 1.5, borderStyle: value ? 'solid' : 'dashed', borderColor: value ? th.colors.success : th.colors.primary, overflow: 'hidden', backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      {value ? (
        <B64Image data={value} style={{ width: '100%', height: 120 }} />
      ) : busy ? (
        <ActivityIndicator color={th.colors.primary} />
      ) : (
        <>
          <Icon name={icon} size={30} color={th.colors.primary} />
          <Txt size="xs" semi color={th.colors.primary} style={{ marginTop: 6 }} center>
            {t(label)}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Voice notes
// ---------------------------------------------------------------------
const VOICE_PRESET = {
  ...RecordingPresets.LOW_QUALITY,
  extension: '.m4a',
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' },
};

export function VoiceRecorder({ value, onChange, maxSec = 60 }) {
  const th = useTheme();
  const { t } = useT();
  const recorder = useAudioRecorder(VOICE_PRESET);
  const [rec, setRec] = useState(false);
  const [sec, setSec] = useState(0);
  const timer = useRef(null);
  const startedAt = useRef(0);
  useEffect(() => () => clearInterval(timer.current), []);
  const start = async () => {
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) return toast('Permission needed', 'error');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setRec(true);
      setSec(0);
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - startedAt.current) / 1000);
        setSec(s);
        if (s >= maxSec) stop();
      }, 250);
    } catch (e) {
      toast('Something went wrong. Please try again.', 'error');
    }
  };
  const stop = async () => {
    clearInterval(timer.current);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setRec(false);
      const dur = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      if (recorder.uri) {
        const data = await fileToBase64(recorder.uri);
        if (data.length > 700 * 1024) return toast('Something went wrong. Please try again.', 'error');
        onChange({ data, dur });
      }
    } catch (e) {
      setRec(false);
      toast('Something went wrong. Please try again.', 'error');
    }
  };
  if (value && !rec) {
    return (
      <Row>
        <View style={{ flex: 1 }}>
          <VoicePlayer data={value.data} dur={value.dur} id="draft" />
        </View>
        <IconBtn name="delete-outline" color={th.colors.danger} onPress={() => onChange(null)} />
      </Row>
    );
  }
  return (
    <Pressable
      onPress={rec ? stop : start}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: th.radius.m, backgroundColor: rec ? `${th.colors.danger}18` : th.colors.input }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: rec ? th.colors.danger : th.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={rec ? 'stop' : 'microphone'} size={24} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Txt semi>{rec ? t('Recording…') : t('Voice note')}</Txt>
        <Txt size="s" sub>
          {rec ? `0:${String(sec).padStart(2, '0')} / 0:${String(maxSec).padStart(2, '0')}` : t('Tap to record')}
        </Txt>
      </View>
    </Pressable>
  );
}

// Plays a base64 voice note (one player at a time)
let activeVoice = null;
export function VoicePlayer({ data, dur = 0, id = 'v', compact }) {
  const th = useTheme();
  const [playing, setPlaying] = useState(false);
  const player = useRef(null);
  useEffect(
    () => () => {
      try {
        player.current?.remove();
      } catch (e) {}
    },
    [],
  );
  const toggle = async () => {
    try {
      if (playing) {
        player.current?.pause();
        setPlaying(false);
        return;
      }
      if (activeVoice && activeVoice !== player.current) {
        try {
          activeVoice.pause();
        } catch (e) {}
      }
      if (!player.current) {
        const uri = await base64ToTempFile(data, `voice_${id}_${String(data.length)}.m4a`);
        player.current = createAudioPlayer({ uri });
        player.current.addListener('playbackStatusUpdate', (st) => {
          if (st.didJustFinish) {
            setPlaying(false);
            player.current?.seekTo(0).catch(() => {});
          }
        });
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      activeVoice = player.current;
      player.current.play();
      setPlaying(true);
    } catch (e) {
      setPlaying(false);
    }
  };
  return (
    <Pressable onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: compact ? 6 : 10, borderRadius: th.radius.m, backgroundColor: th.colors.primarySoft }}>
      <Icon name={playing ? 'pause-circle' : 'play-circle'} size={compact ? 30 : 36} color={th.colors.primary} />
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: `${th.colors.primary}40` }} />
      <Txt size="s" semi color={th.colors.primary}>
        0:{String(dur).padStart(2, '0')}
      </Txt>
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Loud new-job alarm (loops until stopped)
// ---------------------------------------------------------------------
let alarmPlayer = null;
let alarmOn = false;
export async function startAlarm() {
  if (alarmOn) return;
  alarmOn = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' });
    if (!alarmPlayer) alarmPlayer = createAudioPlayer(require('../assets/new_job.wav'));
    alarmPlayer.loop = true;
    alarmPlayer.volume = 1;
    await alarmPlayer.seekTo(0).catch(() => {});
    alarmPlayer.play();
  } catch (e) {}
  Vibration.vibrate([0, 700, 400, 700, 400], true);
}

export function stopAlarm() {
  alarmOn = false;
  try {
    alarmPlayer?.pause();
  } catch (e) {}
  Vibration.cancel();
}

// ---------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------
// Re-renders every `ms` (for countdowns)
export function useNow(ms = 1000, active = true) {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, active]);
  return t;
}

// Runs an async action with toast on error; returns [run, busy]
export function useAction(fn, { success } = {}) {
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => (mounted.current = false), []);
  const run = useCallback(
    async (...args) => {
      if (busy) return;
      setBusy(true);
      try {
        const r = await fn(...args);
        if (success) toast(success, 'success');
        return r;
      } catch (e) {
        const msg = e?.userMessage || (e?.code === 'tid-used' ? 'This transaction ID was already used.' : 'Something went wrong. Please try again.');
        toast(msg, 'error');
        return undefined;
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [fn, busy, success],
  );
  return [run, busy];
}

export function useDebounced(value, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  absFill: StyleSheet.absoluteFillObject,
});

export { MIN };