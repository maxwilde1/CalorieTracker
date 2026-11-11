
import { useState, useEffect } from 'react';
import { View, Text, TextInput, Button, Alert, Image, ScrollView } from 'react-native';

// Imports login, Supabase and our photo API test
import { loginUser, supabase, testListPhotos } from '../lib/supabase';
export default function HomeScreen() {

  // Stores what the user types into the input boxes
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Tracks whether the app is logging in
  const [loading, setLoading] = useState(false);

  // Tracks whether the user is logged in
  const [loggedIn, setLoggedIn] = useState(false);

  // Tracks whether we've finished checking for a saved session
  const [checkingSession, setCheckingSession] = useState(true);

  // Stores the photos returned by Supabase
const [photos, setPhotos] = useState<
  { name: string; url: string }[]
>([]);

// Tracks whether photos are loading
const [loadingPhotos, setLoadingPhotos] = useState(false);

// Retrieves photos from our Edge Function
async function loadPhotos() {
  setLoadingPhotos(true);

  // Calls our secure photo API
  const { data, error } = await supabase.functions.invoke('list-photos', {
    method: 'GET',
  });

  if (error) {
    Alert.alert('Error', 'Could not load photos.');
  } else {
    // Saves the photos so React can display them
    setPhotos(data?.photos ?? []);
  }

  setLoadingPhotos(false);
}
  

  // Runs when the screen first loads
  useEffect(() => {

    // Checks whether Supabase has saved a previous login
    async function checkSession() {

      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.log('Session error:', error.message);
      }

      // Updates login status based on the saved session
      setLoggedIn(!!data.session);

      // Finished checking the session
      setCheckingSession(false);
    }

    checkSession();

    // Listens for login and logout changes
    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, session) => {
        setLoggedIn(!!session);
      });

    // Removes the listener when the screen is closed
    return () => {
      subscription.unsubscribe();
    };

  }, []);

  // Runs when the Login button is pressed
  async function handleLogin() {

    // Prevents multiple login attempts
    if (loading) return;

    setLoading(true);

    // Sends the email and password to Supabase
    const success = await loginUser(email.trim(), password);

    setLoading(false);

    // Shows the login result
    if (success) {
      setLoggedIn(true);
      setPassword('');
      Alert.alert('Success!', 'You are logged in!');
    } else {
      Alert.alert('Login failed', 'Check your email and password.');
    }
  }

  // Shows a loading message while checking saved login
  if (checkingSession) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Text>Checking login...</Text>
      </View>
    );
  }

  // Shows the home screen if already logged in
  if (loggedIn) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>

        <Text style={{ fontSize: 28, marginBottom: 12 }}>
          CalorieTracker
        </Text>

        <Text>
          Welcome back! You're logged in.
        </Text>

        {/* Loads photos when pressed */}
        <Button
            title={loadingPhotos ? 'Loading...' : 'Load My Photos'}
             onPress={loadPhotos}
             disabled={loadingPhotos}
        />

{/* Displays the photos returned by Supabase */}
<ScrollView style={{ marginTop: 20 }}>
  {photos.map((photo) => (
    <View key={photo.name} style={{ marginBottom: 20 }}>

      {/* Displays the actual JPEG from its signed URL */}
      <Image
        source={{ uri: photo.url }}
        style={{ width: '100%', height: 220, borderRadius: 12 }}
        resizeMode="contain"
      />

      <Text numberOfLines={1}>
        {photo.name}
      </Text>

    </View>
  ))}
</ScrollView>



      </View>
    );
  }

  // Otherwise, displays the login screen
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>

      <Text style={{ fontSize: 28, marginBottom: 24 }}>
        CalorieTracker
      </Text>

      {/* Email input */}
      <TextInput
        placeholder="Email"
        placeholderTextColor="#AAAAAA"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={{
          borderWidth: 1,
          borderColor: '#888888',
          padding: 12,
          marginBottom: 12,
          color: '#FFFFFF', // White text when typing
        }}
      />

      {/* Password input */}
      <TextInput
        placeholder="Password"
        placeholderTextColor="#AAAAAA"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={{
          borderWidth: 1,
          borderColor: '#888888',
          padding: 12,
          marginBottom: 20,
          color: '#FFFFFF', // White text when typing
        }}
      />

      {/* Login button */}
      <Button
        title={loading ? 'Logging in...' : 'Log in'}
        onPress={handleLogin}
        disabled={loading}
      />

    </View>
  );
}
