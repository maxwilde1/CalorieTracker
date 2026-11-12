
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

// Import our Supabase functions
import {
  loginUser,
  supabase,
  analysePhoto,
  saveMeal,
  getSavedMeals,
  getDailyTotals,
  getMealsByDate,
} from '../lib/supabase';

// Describes each photo returned by Supabase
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

// Describes a saved meal in our food diary
type SavedMeal = {
  id: string;
  food_name: string;
  calories: number;
  protein_g: number;
  eaten_at: string;
};

export default function HomeScreen() {

  // --------------------------------------------------
  // REACT STATE
  // --------------------------------------------------

  // Stores the login details
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Tracks login status
  const [loading, setLoading] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  // Stores the photos returned by Supabase
  const [photos, setPhotos] = useState<Photo[]>([]);

  // Tracks whether photos are loading
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Stores AI results for each photo
  const [analyses, setAnalyses] = useState<
    Record<string, PhotoAnalysis>
  >({});

  // Tracks which photo is currently being analysed
  const [analysingPhoto, setAnalysingPhoto] =
    useState<string | null>(null);

  // NEW: Stores today's calorie and protein totals
  const [dailyTotals, setDailyTotals] = useState({
    calories: 0,
    protein_g: 0,
  });

  // Stores today's food diary entries
  const [todayMeals, setTodayMeals] = useState<SavedMeal[]>([]);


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

      setLoggedIn(!!data.session);
      setCheckingSession(false);
    }

    checkSession();

    // Listens for login and logout changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {

      setLoggedIn(!!session);

      // Clears private information when logged out
      if (!session) {
        setPhotos([]);
        setAnalyses({});
        setTodayMeals([]);
        setDailyTotals({
          calories: 0,
          protein_g: 0,
        });
      }
    });

    // Removes the listener when the screen closes
    return () => {
      subscription.unsubscribe();
    };

  }, []);


  // --------------------------------------------------
  // LOAD SAVED DATA AFTER LOGIN
  // --------------------------------------------------

  useEffect(() => {

    // Only load data when the user is logged in
    if (loggedIn) {

      // Retrieves previously saved AI analyses
      loadSavedMeals();

      // NEW: Retrieves today's calorie and protein totals
      refreshDailyTotals();

      // Loads today's food diary
      refreshFoodDiary();
    }

  }, [loggedIn]);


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

      Alert.alert(
        'Error',
        'Something went wrong during login.'
      );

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
  // LOAD SAVED MEALS
  // --------------------------------------------------

  async function loadSavedMeals() {

    // Retrieves previously saved meals from PostgreSQL
    const meals = await getSavedMeals();

    // Links each photo filename to its saved analysis
    const savedAnalyses: Record<string, PhotoAnalysis> = {};

    // Meals are returned newest first
    for (const meal of meals) {

      // Keeps the newest saved result for each photo
      if (!savedAnalyses[meal.photo_filename]) {

        savedAnalyses[meal.photo_filename] = {
          food_name: meal.food_name,
          calories: Number(meal.calories),
          protein_g: Number(meal.protein_g),
          notes: meal.notes ?? '',
        };
      }
    }

    // Displays previously saved results
    setAnalyses(savedAnalyses);
  }


  // --------------------------------------------------
  // NEW: REFRESH DAILY NUTRITION TOTALS
  // --------------------------------------------------

  async function refreshDailyTotals() {

    // Calls the function in supabase.ts
    const totals = await getDailyTotals();

    // Updates React state if the request succeeds
    if (totals) {

      setDailyTotals({
        calories: totals.calories,
        protein_g: totals.protein_g,
      });
    }
  }


  // --------------------------------------------------
  // REFRESH TODAY'S FOOD DIARY
  // --------------------------------------------------

  async function refreshFoodDiary() {

    // Gets meals with an eaten_at timestamp from today
    const meals = await getMealsByDate();

    // Convert Supabase numeric values into JavaScript numbers
    setTodayMeals(meals.map((meal) => ({
      id: meal.id,
      food_name: meal.food_name,
      calories: Number(meal.calories),
      protein_g: Number(meal.protein_g),
      eaten_at: meal.eaten_at,
    })));
  }


  // --------------------------------------------------
  // ANALYSE PHOTO AND SAVE MEAL
  // --------------------------------------------------

  async function handleAnalysePhoto(filename: string) {

    // Prevents multiple AI requests at the same time
    if (analysingPhoto !== null) return;

    setAnalysingPhoto(filename);

    try {

      // STEP 1: Ask OpenAI to analyse the photo
      const result = await analysePhoto(filename);

      if (!result) {

        Alert.alert(
          'Analysis failed',
          'Could not analyse this photo.'
        );

        return;
      }

      // STEP 2: Display the AI result
      setAnalyses((previous) => ({
        ...previous,
        [filename]: result,
      }));

      // STEP 3: Save or update the meal in PostgreSQL
      const saved = await saveMeal(filename, result);

      if (saved) {

        // NEW: Recalculate totals after saving the meal
        await refreshDailyTotals();
        await refreshFoodDiary();

        Alert.alert(
          'Meal saved!',
          'Your calorie and protein estimates are saved.'
        );

      } else {

        Alert.alert(
          'Save failed',
          'Analysis worked, but the meal was not saved.'
        );
      }

    } catch (error) {

      console.log('Analysis error:', error);

      Alert.alert(
        'Error',
        'Something went wrong.'
      );

    } finally {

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

        <Text style={{ marginBottom: 12 }}>
          Welcome back! You're logged in.
        </Text>


        {/* ------------------------------------------ */}
        {/* NEW: TODAY'S CALORIE AND PROTEIN TOTALS */}
        {/* ------------------------------------------ */}

        <View
          style={{
            flexDirection: 'row',
            marginBottom: 20,
            gap: 12,
          }}
        >

          {/* Calories box */}
          <View
            style={{
              flex: 1,
              padding: 16,
              borderWidth: 1,
              borderColor: '#888888',
              borderRadius: 12,
            }}
          >

            <Text style={{ fontSize: 13 }}>
              Today's Calories
            </Text>

            <Text
              style={{
                fontSize: 24,
                fontWeight: 'bold',
                marginTop: 6,
              }}
            >
              {Math.round(dailyTotals.calories)} kcal
            </Text>

          </View>


          {/* Protein box */}
          <View
            style={{
              flex: 1,
              padding: 16,
              borderWidth: 1,
              borderColor: '#888888',
              borderRadius: 12,
            }}
          >

            <Text style={{ fontSize: 13 }}>
              Today's Protein
            </Text>

            <Text
              style={{
                fontSize: 24,
                fontWeight: 'bold',
                marginTop: 6,
              }}
            >
              {Math.round(dailyTotals.protein_g)} g
            </Text>

          </View>

        </View>


        {/* Today's food diary */}
        <Text
          style={{
            fontSize: 20,
            fontWeight: 'bold',
            marginBottom: 12,
          }}
        >
          Today's Food Diary
        </Text>

        {todayMeals.length === 0 ? (
          <Text style={{ marginBottom: 20 }}>
            No meals recorded today.
          </Text>
        ) : (
          <ScrollView
            style={{ maxHeight: 240, marginBottom: 20 }}
            nestedScrollEnabled
          >
            {todayMeals.map((meal) => (
              <View
                key={meal.id}
                style={{
                  padding: 12,
                  borderWidth: 1,
                  borderColor: '#888888',
                  borderRadius: 10,
                  marginBottom: 8,
                }}
              >
                {/* Meal name */}
                <Text style={{ fontSize: 16, fontWeight: 'bold' }}>
                  {meal.food_name}
                </Text>

                {/* Calories and protein */}
                <Text style={{ marginTop: 4 }}>
                  🔥 {Math.round(meal.calories)} kcal{'  '}
                  💪 {Math.round(meal.protein_g)} g protein
                </Text>

                {/* Time the meal was eaten */}
                <Text style={{ marginTop: 4, opacity: 0.7 }}>
                  {new Date(meal.eaten_at).toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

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


        {/* ------------------------------------------ */}
        {/* PHOTO GALLERY */}
        {/* ------------------------------------------ */}

        <ScrollView
          style={{ marginTop: 20 }}
          contentContainerStyle={{ paddingBottom: 40 }}
        >

          {/* Creates one section for each photo */}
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


              {/* Displays the filename */}
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  marginBottom: 10,
                }}
              >
                {photo.name}
              </Text>


              {/* Button to analyse the photo using OpenAI */}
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


              {/* Displays previously saved or new AI results */}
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

                  {/* Food name */}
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


                  {/* AI notes */}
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
