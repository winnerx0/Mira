import React, { createContext, useContext, useMemo, useState } from 'react';
import { lightPalettes, darkPalettes, type Palette } from './palettes';
import type { KeyValueStore } from '../data/preferences/store';
import { PreferenceKeys } from '../data/preferences/keys';
import { useColorScheme } from 'react-native';

import {
  AmoledColorScheme,
  DarkColorScheme,
  LightColorScheme,
  type ColorScheme,
} from './tokens';

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';

export function resolveColorScheme(
  mode: ThemeMode,
  systemScheme: string | null | undefined,
): { readonly colors: ColorScheme; readonly isDark: boolean } {
  if (mode === 'amoled') {
    return { colors: AmoledColorScheme, isDark: true };
  }
  if (mode === 'dark') {
    return { colors: DarkColorScheme, isDark: true };
  }
  if (mode === 'light') {
    return { colors: LightColorScheme, isDark: false };
  }
  const isDark = systemScheme === 'dark';
  return { colors: isDark ? DarkColorScheme : LightColorScheme, isDark };
}

export function getGridColumns(windowWidth: number): number {
  if (windowWidth >= 900) {
    return 5;
  }
  if (windowWidth >= 600) {
    return 4;
  }
  return 3;
}

export const TABLET_BREAKPOINT_WIDTH = 600;

interface ThemeContextValue {
  readonly mode: ThemeMode;
  readonly colors: ColorScheme;
  readonly isDark: boolean;
  readonly light: Palette;
  readonly dark: Palette;
  readonly setLight: (palette: Palette) => void;
  readonly setDark: (palette: Palette) => void;
  readonly setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  readonly storage?: KeyValueStore;
  readonly initialMode?: ThemeMode;
  readonly children: React.ReactNode;
}

function useSavedPalette(
  storage: KeyValueStore | undefined,
  key: string,
  choices: readonly Palette[],
) {
  const [palette, setPalette] = useState(() => {
    const name = storage?.getString(key);
    return choices.find(choice => choice.name === name) ?? choices[0];
  });
  React.useEffect(() => {
    storage?.setString(key, palette.name);
  }, [storage, key, palette]);
  return [palette, setPalette] as const;
}

export function ThemeProvider({
  storage,
  initialMode = 'system',
  children,
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = storage?.getString(PreferenceKeys.theme);
    return saved === 'light' ||
      saved === 'dark' ||
      saved === 'amoled' ||
      saved === 'system'
      ? saved
      : initialMode;
  });
  React.useEffect(() => {
    storage?.setString(PreferenceKeys.theme, mode);
  }, [mode, storage]);

  const [light, setLight] = useSavedPalette(
    storage,
    PreferenceKeys.lightTheme,
    lightPalettes,
  );
  const [dark, setDark] = useSavedPalette(
    storage,
    PreferenceKeys.darkTheme,
    darkPalettes,
  );
  const value = useMemo<ThemeContextValue>(() => {
    const resolved = resolveColorScheme(mode, systemScheme);
    const palette = resolved.isDark ? dark : light;
    return {
      mode,
      light,
      dark,
      setLight,
      setDark,
      colors:
        mode === 'amoled'
          ? { ...palette.colors, surface: AmoledColorScheme.surface }
          : palette.colors,
      isDark: resolved.isDark,
      setMode,
    };
  }, [mode, systemScheme, light, dark, setLight, setDark]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

export function SurfaceTheme({
  colors,
  children,
}: {
  colors: ColorScheme;
  children: React.ReactNode;
}) {
  const parent = useTheme();
  return (
    <ThemeContext.Provider value={{ ...parent, colors }}>
      {children}
    </ThemeContext.Provider>
  );
}
