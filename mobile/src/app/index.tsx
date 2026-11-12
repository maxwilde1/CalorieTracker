
import { useState, useEffect } from 'react';

import {
  View,
  Text,
  TextInput,
  Button,
  Alert,
  Image,
  ScrollView,
} from 'react-native';

// Imports our Supabase login and photo functions
import {
  loginUser,
  supabase,
  analysePhoto,
} from '../lib/supabase';

// Describes the information returned for each photo
type Photo = {
  name: string;
  url: string;
};

// Describes the nutrition results returned by OpenAI
type PhotoAnalysis = {
  food_name: string;
  calories: number;
  protein_g: number;
  notes: string;
};

export default function HomeScreen() {

  // Stores what the user types into the login boxes
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Tracks whether the app is logging in
  const [loading, setLoading] = useState(false);

  // Tracks whether the user is logged in
  const [loggedIn, setLoggedIn] = useState(false);

  // Tracks whether we've checked for a saved session
  const [checkingSession, setCheckingSession] = useState(true);

  // Stores the photos returned by Supabase
  const [photos, setPhotos] = useState<Photo[]>([]);

  // Tracks whether photos are loading
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Stores AI results using each photo's filename as its key
  const [analyses, setAnalyses] = useState<
    Record<string, PhotoAnalysis>
  >({});

  // Tracks which photo is currently being analysed
  const [analysingPhoto, setAnalysingPhoto] =
    useState<string | null>(null);


  // --------------------------------------------------
  // CHECK SAVED LOGIN SESSION
  // --------------------------------------------------

  useEffect(() => {

    // Checks whether Supabase remembers a previous login
    async function checkSession() {

      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.log('Session error:', error.message);
      }

      // Updates login status
      setLoggedIn(!!data.session);

      // Finished checking the session
      setCheckingSession(false);
    }

    checkSession();

    // Listens for login/logout changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {

      setLoggedIn(!!session);

      // Clears private data when the user logs out
      if (!session) {
        setPhotos([]);
        setAnalyses({});
      }
    });

    // Removes the listener when the screen closes
    return () => {
      subscription.unsubscribe();
    };

  }, []);


  // --------------------------------------------------
  // LOGIN
  // --------------------------------------------------

  async function handleLogin() {

    // Prevents multiple login attempts
    if (loading) return;

    setLoading(true);

    try {

      // Sends email and password to Supabase
      const success = await loginUser(email.trim(), password);

      if (success) {

        setLoggedIn(true);
        setPassword('');

        Alert.alert('Success!', 'You are logged in!');

      } else {

        Alert.alert(
          'Login failed',
          'Check your email and password.'
        );
      }

    } catch {

      Alert.alert('Error', 'Something went wrong during login.');

    } finally {

      setLoading(false);
    }
  }


  // --------------------------------------------------
  // LOAD PHOTOS FROM SUPABASE
  // --------------------------------------------------

  async function loadPhotos() {

    // Prevents duplicate requests
    if (loadingPhotos) return;

    setLoadingPhotos(true);

    try {

      // Calls our secure list-photos Edge Function
      const { data, error } = await supabase.functions.invoke(
        'list-photos',
        {
          method: 'GET',
        }
      );

      if (error) {

        console.log('Photo loading error:', error.message);

        Alert.alert(
          'Error',
          'Could not load photos.'
        );

        return;
      }

      // Stores the photos in React state
      setPhotos(data?.photos ?? []);

    } catch {

      Alert.alert(
        'Error',
        'Something went wrong loading photos.'
      );

    } finally {

      setLoadingPhotos(false);
    }
  }


  // --------------------------------------------------
  // ANALYSE A FOOD PHOTO USING OPENAI
  // --------------------------------------------------

  async function handleAnalysePhoto(filename: string) {

    // Prevents multiple AI requests at the same time
    if (analysingPhoto !== null) return;

    // Remembers which photo is being analysed
    setAnalysingPhoto(filename);

    try {

      // Calls analyse-photo through our Supabase helper
      const result = await analysePhoto(filename);

      if (result) {

        // Stores the AI result against this photo
        setAnalyses((previous) => ({
          ...previous,
          [filename]: result,
        }));

      } else {

        Alert.alert(
          'Analysis failed',
          'Could not analyse this photo. Please try again.'
        );
      }

    } catch (error) {

      console.log('Analysis error:', error);

      Alert.alert(
        'Error',
        'Something went wrong analysing the photo.'
      );

    } finally {

      // Re-enables the Analyse Photo buttons
      setAnalysingPhoto(null);
    }
  }


  // --------------------------------------------------
  // LOADING SCREEN
  // --------------------------------------------------

  if (checkingSession) {

    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Text>Checking login...</Text>
      </View>
    );
  }


  // --------------------------------------------------
  // LOGGED-IN HOME SCREEN
  // --------------------------------------------------

  if (loggedIn) {

    return (
      <View
        style={{
          flex: 1,
          padding: 24,
          paddingTop: 60,
        }}
      >

        {/* App heading */}
        <Text
          style={{
            fontSize: 28,
            fontWeight: 'bold',
            marginBottom: 12,
          }}
        >
          CalorieTracker
        </Text>

        <Text style={{ marginBottom: 20 }}>
          Welcome back! You're logged in.
        </Text>


        {/* Button to retrieve photos from Supabase */}
        <Button
          title={
            loadingPhotos
              ? 'Loading...'
              : 'Load My Photos'
          }
          onPress={loadPhotos}
          disabled={loadingPhotos}
        />


        {/* Scrollable photo gallery */}
        <ScrollView
          style={{ marginTop: 20 }}
          contentContainerStyle={{ paddingBottom: 40 }}
        >

          {/* Creates one section for every photo */}
          {photos.map((photo) => (

            <View
              key={photo.name}
              style={{
                marginBottom: 24,
              }}
            >

              {/* Displays the JPEG using its signed URL */}
              <Image
                source={{ uri: photo.url }}
                style={{
                  width: '100%',
                  height: 220,
                  borderRadius: 12,
                  marginBottom: 10,
                }}
                resizeMode="contain"
              />


              {/* Displays the photo filename */}
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  marginBottom: 10,
                }}
              >
                {photo.name}
              </Text>


              {/* Button to send this photo to OpenAI */}
              <Button
                title={
                  analysingPhoto === photo.name
                    ? 'Analysing...'
                    : 'Analyse Photo'
                }
                onPress={() =>
                  handleAnalysePhoto(photo.name)
                }
                disabled={analysingPhoto !== null}
              />


              {/* Only displays results after successful analysis */}
              {analyses[photo.name] && (

                <View
                  style={{
                    marginTop: 12,
                    padding: 16,
                    borderWidth: 1,
                    borderColor: '#888888',
                    borderRadius: 12,
                  }}
                >

                  {/* Food identified by AI */}
                  <Text
                    style={{
                      fontSize: 18,
                      fontWeight: 'bold',
                      marginBottom: 10,
                    }}
                  >
                    {analyses[photo.name].food_name}
                  </Text>


                  {/* Estimated calories */}
                  <Text
                    style={{
                      fontSize: 16,
                      marginBottom: 6,
                    }}
                  >
                    🔥 {analyses[photo.name].calories} kcal
                  </Text>


                  {/* Estimated protein */}
                  <Text
                    style={{
                      fontSize: 16,
                      marginBottom: 10,
                    }}
                  >
                    💪 {analyses[photo.name].protein_g} g protein
                  </Text>


                  {/* AI explanation and uncertainty */}
                  <Text
                    style={{
                      fontSize: 13,
                      opacity: 0.8,
                    }}
                  >
                    {analyses[photo.name].notes}
                  </Text>

                </View>
              )}

            </View>
          ))}

        </ScrollView>

      </View>
    );
  }


  // --------------------------------------------------
  // LOGIN SCREEN
  // --------------------------------------------------

  return (

    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: 24,
      }}
    >

      <Text
        style={{
          fontSize: 28,
          marginBottom: 24,
        }}
      >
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
          color: '#FFFFFF',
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
          color: '#FFFFFF',
        }}
      />


      {/* Login button */}
      <Button
        title={
          loading
            ? 'Logging in...'
            : 'Log in'
        }
        onPress={handleLogin}
        disabled={loading}
      />

    </View>
  );
}
