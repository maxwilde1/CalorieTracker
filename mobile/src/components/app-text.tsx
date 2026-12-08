// Light / dark mode helpers shared by every screen.
// (These used to live at the top of the big index.tsx file.)

import { Text as RNText, useColorScheme, type TextProps } from 'react-native';

// The app's light and dark colour palette
import { Colors } from '@/constants/theme';

// Returns the colours for the phone's current mode (light or dark).
// useColorScheme() gives 'dark', 'light' or null, so anything that
// is not 'dark' falls back to the light colours.
export function useThemeColors() {
  const scheme = useColorScheme();
  return Colors[scheme === 'dark' ? 'dark' : 'light'];
}

// Our own Text component. It works exactly like React Native's Text,
// but always uses the right text colour: white in dark mode and black
// in light mode. Our style comes first in the list, so a style passed
// in by the caller can still override it.
export function Text({ style, ...props }: TextProps) {
  const colors = useThemeColors();
  return <RNText style={[{ color: colors.text }, style]} {...props} />;
}
