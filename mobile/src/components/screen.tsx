// A scrolling page used by every tab.
//
// It keeps the content clear of the iPhone's top notch and of the tab bar
// at the bottom, and optionally adds "pull down to refresh".

import type { ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

// The padding a tab page needs (also used by the Photos list)
export function useScreenPadding() {

  // The unsafe areas of this phone (notch at the top, home bar at the bottom)
  const insets = useSafeAreaInsets();

  return {
    padding: 24,
    // On the web the tab bar floats along the top, so leave room for it
    paddingTop: Platform.OS === 'web' ? 128 : insets.top + 16,
    paddingBottom: insets.bottom + BottomTabInset + 24,
  };
}

type ScreenProps = {
  children: ReactNode;
  refreshing?: boolean;       // true while a pull-to-refresh is running
  onRefresh?: () => void;     // if given, pulling down calls this
};

export function Screen({ children, refreshing = false, onRefresh }: ScreenProps) {

  const padding = useScreenPadding();

  return (
    <ScrollView
      contentContainerStyle={padding}
      // Lets buttons inside forms be tapped while the keyboard is open
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}
