import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, View, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { Text } from '@/components/app-text';
import LoginScreen from '@/components/login-screen';
import { Colors } from '@/constants/theme';
import { GoalsProvider } from '@/lib/goals-context';
import { supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

// The root layout is now also the LOGIN GATE:
//   - still checking for a saved login  -> "Checking login..."
//   - logged out                        -> the login screen
//   - logged in                         -> the four tabs
// Because the tabs only exist while logged in, logging out removes them
// (and everything they were holding), so no private data is left behind.
export default function RootLayout() {

  const colorScheme = useColorScheme();
  const backgroundColor = Colors[colorScheme === 'dark' ? 'dark' : 'light'].background;

  // On the WEBSITE nothing paints the page background, so it stays white.
  // An iPhone in dark mode then shows white text on a white page.
  // This colours the whole page (including the area you see when you
  // pull past the edge) to match the light or dark theme.
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.style.backgroundColor = backgroundColor;
      document.body.style.backgroundColor = backgroundColor;
    }
  }, [backgroundColor]);

  const [checkingSession, setCheckingSession] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {

    // Checks whether Supabase remembers a previous login
    async function checkSession() {

      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.log('Session error:', error.message);
      }

      setLoggedIn(!!data.session);
      setCheckingSession(false);
    }

    checkSession();

    // Listens for login and logout changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(!!session);
    });

    // Removes the listener when the app closes
    return () => {
      subscription.unsubscribe();
    };

  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Fills the screen with the theme background (see above) */}
      <View style={{ flex: 1, backgroundColor }}>
      <AnimatedSplashOverlay />

      {checkingSession ? (

        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Text>Checking login...</Text>
        </View>

      ) : loggedIn ? (

        // GoalsProvider loads the goals once and shares them with the tabs
        <GoalsProvider>
          <AppTabs />
        </GoalsProvider>

      ) : (

        <LoginScreen onLoggedIn={() => setLoggedIn(true)} />

      )}
      </View>
    </ThemeProvider>
  );
}
