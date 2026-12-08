import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { Text } from '@/components/app-text';
import LoginScreen from '@/components/login-screen';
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
    </ThemeProvider>
  );
}
