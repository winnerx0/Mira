/**
 * Spacing tokens aligned with org.nekomanga.presentation.theme.Size.
 */
export const Size = {
  none: 0,
  tiny: 2,
  extraSmall: 4,
  small: 8,
  smedium: 12,
  medium: 16,
  large: 24,
  extraLarge: 32,
  huge: 48,
} as const;

export interface ColorScheme {
  readonly primary: string;
  readonly onPrimary: string;
  readonly surface: string;
  readonly surfaceVariant: string;
  readonly onSurface: string;
  readonly onSurfaceVariant: string;
  readonly outline: string;
}

export const LightColorScheme: ColorScheme = {
  primary: '#785322',
  onPrimary: '#FFFFFF',
  surface: '#F9EFE6',
  surfaceVariant: '#EDE0D2',
  onSurface: '#261C14',
  onSurfaceVariant: '#594A3B',
  outline: '#897868',
};

export const DarkColorScheme: ColorScheme = {
  primary: '#F2BE77',
  onPrimary: '#432B09',
  surface: '#18120E',
  surfaceVariant: '#423326',
  onSurface: '#F7E9DB',
  onSurfaceVariant: '#D9C5AF',
  outline: '#A99078',
};

export const AmoledColorScheme: ColorScheme = {
  ...DarkColorScheme,
  surface: '#000000',
};
