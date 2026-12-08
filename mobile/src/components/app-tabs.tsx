import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform, useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

// The four tabs. Each name matches a file in src/app:
//   index    -> index.tsx     (Today)
//   photos   -> photos.tsx
//   summary  -> summary.tsx
//   settings -> settings.tsx
export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];

  // iPhones get proper SF Symbol icons. Other platforms fall back to the
  // template's two sample pictures (home and explore).
  const homePng = require('@/assets/images/tabIcons/home.png');
  const explorePng = require('@/assets/images/tabIcons/explore.png');

  const isIos = Platform.OS === 'ios';

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>

      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        {isIos ? (
          <NativeTabs.Trigger.Icon sf="fork.knife" />
        ) : (
          <NativeTabs.Trigger.Icon src={homePng} renderingMode="template" />
        )}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="photos">
        <NativeTabs.Trigger.Label>Photos</NativeTabs.Trigger.Label>
        {isIos ? (
          <NativeTabs.Trigger.Icon sf="photo" />
        ) : (
          <NativeTabs.Trigger.Icon src={explorePng} renderingMode="template" />
        )}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="summary">
        <NativeTabs.Trigger.Label>Summary</NativeTabs.Trigger.Label>
        {isIos ? (
          <NativeTabs.Trigger.Icon sf="chart.bar" />
        ) : (
          <NativeTabs.Trigger.Icon src={explorePng} renderingMode="template" />
        )}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        {isIos ? (
          <NativeTabs.Trigger.Icon sf="gearshape" />
        ) : (
          <NativeTabs.Trigger.Icon src={explorePng} renderingMode="template" />
        )}
      </NativeTabs.Trigger>

    </NativeTabs>
  );
}
