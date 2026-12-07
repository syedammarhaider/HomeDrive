// Themes, dark mode, font size and saved user preferences.
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFS_KEY = 'hd_prefs_v1';

// 6 colour themes. Each has a light and dark variant.
export const THEMES = {
  ocean: { name: 'Ocean', primary: '#0E7C7B', primaryDark: '#0A5C5B', accent: '#FFB800' },
  royal: { name: 'Royal', primary: '#4F46E5', primaryDark: '#3730A3', accent: '#F59E0B' },
  emerald: { name: 'Emerald', primary: '#059669', primaryDark: '#047857', accent: '#F97316' },
  sunset: { name: 'Sunset', primary: '#EA580C', primaryDark: '#C2410C', accent: '#0EA5E9' },
  rose: { name: 'Rose', primary: '#E11D48', primaryDark: '#BE123C', accent: '#14B8A6' },
  graphite: { name: 'Graphite', primary: '#334155', primaryDark: '#1E293B', accent: '#22C55E' },
};
export const THEME_IDS = Object.keys(THEMES);

// ---- Saved preferences (survive app restarts) -------------------------
export const usePrefs = create((set, get) => ({
  loaded: false,
  themeId: 'ocean',
  mode: 'system', // 'system' | 'light' | 'dark'
  fontScale: 1, // 1 | 1.15 | 1.3
  lang: 'en', // 'en' | 'ur'
  langChosen: false,
  introSeen: false,
  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        set({ ...p, loaded: true });
        return;
      }
    } catch (e) {}
    set({ loaded: true });
  },
  setPref: async (patch) => {
    set(patch);
    try {
      const { themeId, mode, fontScale, lang, langChosen, introSeen } = { ...get(), ...patch };
      await AsyncStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ themeId, mode, fontScale, lang, langChosen, introSeen }),
      );
    } catch (e) {}
  },
}));

function mix(hex, amount, toward = '#FFFFFF') {
  const a = hex.replace('#', '');
  const b = toward.replace('#', '');
  const ch = (h, i) => parseInt(h.substr(i, 2), 16);
  const out = [0, 2, 4]
    .map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * amount))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
  return `#${out}`;
}

export function buildTheme(themeId = 'ocean', dark = false, fontScale = 1) {
  const t = THEMES[themeId] || THEMES.ocean;
  const primary = dark ? mix(t.primary, 0.18) : t.primary;
  const colors = dark
    ? {
        primary,
        primaryDark: t.primary,
        primarySoft: mix(t.primary, 0.75, '#0B1220'),
        onPrimary: '#FFFFFF',
        accent: t.accent,
        bg: '#0B1220',
        card: '#121A2B',
        card2: '#18223A',
        text: '#F1F5F9',
        sub: '#94A3B8',
        muted: '#64748B',
        border: '#25314A',
        input: '#18223A',
        danger: '#F87171',
        success: '#34D399',
        warning: '#FBBF24',
        info: '#60A5FA',
        overlay: 'rgba(0,0,0,0.6)',
        shadow: '#000000',
      }
    : {
        primary,
        primaryDark: t.primaryDark,
        primarySoft: mix(t.primary, 0.88),
        onPrimary: '#FFFFFF',
        accent: t.accent,
        bg: '#F5F7FA',
        card: '#FFFFFF',
        card2: '#F1F4F8',
        text: '#0F172A',
        sub: '#475569',
        muted: '#94A3B8',
        border: '#E2E8F0',
        input: '#F1F4F8',
        danger: '#DC2626',
        success: '#16A34A',
        warning: '#D97706',
        info: '#2563EB',
        overlay: 'rgba(15,23,42,0.5)',
        shadow: '#0F172A',
      };
  const fs = (n) => Math.round(n * fontScale);
  return {
    id: themeId,
    dark,
    colors,
    radius: { s: 8, m: 12, l: 18, xl: 26, pill: 999 },
    space: { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 },
    font: { xs: fs(11), s: fs(13), m: fs(15), l: fs(17), xl: fs(21), xxl: fs(27), hero: fs(34) },
  };
}

// Hook used by every screen: const th = useTheme();
export function useTheme() {
  const scheme = useColorScheme();
  const themeId = usePrefs((s) => s.themeId);
  const mode = usePrefs((s) => s.mode);
  const fontScale = usePrefs((s) => s.fontScale);
  const dark = mode === 'dark' || (mode === 'system' && scheme === 'dark');
  // buildTheme is cheap, but memoise per combination to keep object identity stable
  const key = `${themeId}|${dark}|${fontScale}`;
  if (!cache[key]) cache[key] = buildTheme(themeId, dark, fontScale);
  return cache[key];
}
const cache = {};