
import { useState, useEffect, useRef } from 'react';

import {
  View,
  Text as RNText,   // React Native's own Text, renamed so we can wrap it below
  TextInput,
  Button,
  Alert,
  Image,
  ScrollView,
  useColorScheme,
  type TextProps,
} from 'react-native';

// The app's light and dark colour palette
import { Colors } from '@/constants/theme';

// The native date and time picker (installed with expo install)
import DateTimePicker from '@react-native-community/datetimepicker';

// Import our Supabase functions
import {
  loginUser,
  supabase,
  analysePhoto,
  saveMeal,
  getSavedMeals,
  getDailyTotals,
  getMealsByDate,
  deleteMeal,
  updateMeal,
  logoutUser,
  getGoals,
  saveGoals,
  sendPasswordResetCode,
  resetPasswordWithCode,
  type Goals,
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

// --------------------------------------------------
// DATE HELPERS (used by the diary's date navigation)
// --------------------------------------------------

// True when two Dates fall on the same calendar day (local time).
// We compare year, month and day separately so the time of day is ignored.
function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Turns a Date into a friendly label: "Today", "Yesterday" or e.g. "Tue 1 Dec".
function formatDayLabel(date: Date) {
  const today = new Date();

  // Build "yesterday" by moving today back by one day
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';

  // Only show the year when the date is not in the current year
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  });
}

// --------------------------------------------------
// FEATURE SWITCH: PASSWORD RECOVERY
// --------------------------------------------------

// The "Forgot password?" button is hidden while this is false.
// The recovery code below is finished, but it only works once Supabase
// has a custom email sender (SMTP) set up, because the emailed code must
// be added to the Reset Password email template, and Supabase only allows
// editing templates with custom SMTP.
// To turn it on later: set up SMTP, put {{ .Token }} in the template, then
// change false to true.
const PASSWORD_RECOVERY_ENABLED: boolean = false;


// --------------------------------------------------
// GOAL HELPERS
// --------------------------------------------------

// Turns the text typed into a goal box into a number.
// Blank is allowed and means "no goal" (null).
// Returns { ok: false } when the text is not a sensible whole number.
function parseGoal(text: string, max: number) {

  const cleaned = text.trim().replace(',', '.');

  if (cleaned === '') return { ok: true, value: null as number | null };

  const number = Number(cleaned);

  if (!Number.isFinite(number) || number <= 0 || number > max) {
    return { ok: false, value: null as number | null };
  }

  return { ok: true, value: Math.round(number) as number | null };
}

// Works out how far through a daily goal someone is.
// percent is for the width of the bar (never more than 100).
function goalProgress(total: number, goal: number, unit: string) {

  const percent = Math.min(100, Math.max(0, (total / goal) * 100));
  const difference = Math.round(goal - total);

  return {
    percent,
    over: difference < 0,
    label:
      difference >= 0
        ? `${difference} ${unit} left of ${goal}`
        : `${-difference} ${unit} over ${goal}`,
  };
}


// --------------------------------------------------
// LIGHT / DARK MODE COLOURS
// --------------------------------------------------

// Returns the colours for the phone's current mode (light or dark).
// useColorScheme() gives 'dark', 'light' or null, so anything that
// is not 'dark' falls back to the light colours.
function useThemeColors() {
  const scheme = useColorScheme();
  return Colors[scheme === 'dark' ? 'dark' : 'light'];
}

// Our own Text component. It works exactly like React Native's Text,
// but always uses the right text colour: white in dark mode and black
// in light mode. Every <Text> in this file now uses this version.
// Our style comes first in the list, so a style passed in by the caller
// can still override it.
function Text({ style, ...props }: TextProps) {
  const colors = useThemeColors();
  return <RNText style={[{ color: colors.text }, style]} {...props} />;
}

export default function HomeScreen() {

  // --------------------------------------------------
  // REACT STATE
  // --------------------------------------------------

  // Colours for the current light or dark mode
  const colors = useThemeColors();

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

  // Stores the food diary entries for the selected day
  // (the name todayMeals is kept, but it now holds whichever day is selected)
  const [todayMeals, setTodayMeals] = useState<SavedMeal[]>([]);

  // NEW: Which day the diary and totals are showing (starts as today)
  const [selectedDate, setSelectedDate] = useState(new Date());

  // NEW: A "ref" stores a value that can change without re-drawing the screen.
  // We use it to remember which day is currently selected, so a slow
  // response for an old day can be ignored (see the refresh functions).
  const selectedDateRef = useRef(selectedDate);

  // NEW: The id of the meal currently being deleted (null = none).
  // Used to stop the Delete button being pressed twice.
  const [deletingMealId, setDeletingMealId] = useState<string | null>(null);

  // NEW: Did the diary and totals load? 'loading', 'error' or 'ready'.
  // This lets the screen tell a FAILED request apart from an empty day.
  const [dayStatus, setDayStatus] =
    useState<'loading' | 'error' | 'ready'>('loading');

  // NEW: Daily goals (null = not set) and the goals form
  const [goals, setGoals] = useState<Goals>({
    calorie_goal: null,
    protein_goal_g: null,
  });
  const [showGoalsForm, setShowGoalsForm] = useState(false);
  const [goalCaloriesText, setGoalCaloriesText] = useState('');
  const [goalProteinText, setGoalProteinText] = useState('');
  const [savingGoals, setSavingGoals] = useState(false);

  // NEW: Forgot-password screens.
  // 'login' = normal login, 'request-code' = ask for an emailed code,
  // 'enter-code' = type the code and a new password.
  const [authMode, setAuthMode] =
    useState<'login' | 'request-code' | 'enter-code'>('login');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // NEW: Editing a meal.
  // editingMealId is the meal whose card is open for editing (null = none).
  // The text boxes always hold TEXT, so the three values are strings
  // here and are converted to numbers when we save.
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCalories, setEditCalories] = useState('');
  const [editProtein, setEditProtein] = useState('');

  // NEW: The date and time being edited (a real Date, not text)
  const [editEatenAt, setEditEatenAt] = useState(new Date());
  const [savingEdit, setSavingEdit] = useState(false);

  // Look of the edit text boxes (uses the light/dark text colour)
  const editInputStyle = {
    borderWidth: 1,
    borderColor: '#888888',
    borderRadius: 6,
    padding: 8,
    marginTop: 4,
    color: colors.text,
  };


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
        setSelectedDate(new Date());
        setEditingMealId(null);
        setGoals({ calorie_goal: null, protein_goal_g: null });
        setShowGoalsForm(false);
        setAuthMode('login');
        setDayStatus('loading');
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

      // NEW: Retrieves the saved daily goals
      loadGoals();
    }

  }, [loggedIn]);


  // --------------------------------------------------
  // NEW: RELOAD TOTALS AND DIARY WHEN THE DAY CHANGES
  // --------------------------------------------------

  // The [loggedIn, selectedDate] list at the end means: "run this code
  // after login, and again every time selectedDate changes".
  useEffect(() => {

    if (loggedIn) {

      // Remember which day we are now showing
      selectedDateRef.current = selectedDate;

      // Clear the previous day straight away, so one day's numbers are
      // never shown under another day's label while we wait
      setTodayMeals([]);
      setDailyTotals({ calories: 0, protein_g: 0 });

      refreshDay(selectedDate, true);
    }

  }, [loggedIn, selectedDate]);


  // --------------------------------------------------
  // NEW: MOVE THE DIARY BACK OR FORWARD BY WHOLE DAYS
  // --------------------------------------------------

  // offset is -1 to go back one day, +1 to go forward one day
  function changeDay(offset: number) {

    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + offset);

    // Never go into the future: there can be no meals there yet
    if (newDate > new Date()) return;

    // Close any open edit: its card is about to leave the screen
    cancelEditing();

    setSelectedDate(newDate);
  }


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

    // null means the request failed. Keep the results already on screen
    // instead of wiping them.
    if (meals === null) return;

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
  // NEW: LOAD THE TOTALS AND THE DIARY FOR ONE DAY
  // --------------------------------------------------

  // Loads both the totals and the meals for a day, at the same time.
  // date defaults to the selected day, so existing calls still work.
  // showLoading is true when the user has just moved to a new day.
  async function refreshDay(date: Date = selectedDate, showLoading = false) {

    if (showLoading) setDayStatus('loading');

    // Promise.all runs both requests together and waits for both
    const [totals, meals] = await Promise.all([
      getDailyTotals(date),
      getMealsByDate(date),
    ]);

    // If the user moved to another day while we waited, drop this answer
    if (!isSameDay(date, selectedDateRef.current)) return;

    // null means a request FAILED. This is different from an empty day,
    // which comes back as an empty list.
    if (totals === null || meals === null) {
      setDayStatus('error');
      return;
    }

    setDailyTotals({
      calories: totals.calories,
      protein_g: totals.protein_g,
    });

    // Convert Supabase numeric values into JavaScript numbers
    setTodayMeals(meals.map((meal) => ({
      id: meal.id,
      food_name: meal.food_name,
      calories: Number(meal.calories),
      protein_g: Number(meal.protein_g),
      eaten_at: meal.eaten_at,
    })));

    setDayStatus('ready');
  }


  // --------------------------------------------------
  // NEW: LOG OUT
  // --------------------------------------------------

  function handleLogout() {

    Alert.alert(
      'Log out?',
      'You will need your email and password to log back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {

            const loggedOut = await logoutUser();

            // When it works, the login listener at the top of this file
            // sees the change and shows the login screen by itself.
            if (!loggedOut) {
              Alert.alert('Could not log out', 'Please try again.');
            }
          },
        },
      ]
    );
  }


  // --------------------------------------------------
  // NEW: DAILY GOALS
  // --------------------------------------------------

  // Loads the saved goals (if the request fails we just show no goals)
  async function loadGoals() {
    const saved = await getGoals();
    if (saved) setGoals(saved);
  }

  // Opens the goals form with the current goals filled in
  function openGoalsForm() {
    setGoalCaloriesText(goals.calorie_goal ? String(goals.calorie_goal) : '');
    setGoalProteinText(goals.protein_goal_g ? String(goals.protein_goal_g) : '');
    setShowGoalsForm(true);
  }

  // Checks and saves the goals
  async function handleSaveGoals() {

    if (savingGoals) return;

    // Calories up to 20000, protein up to 1000 g. Blank = no goal.
    const calories = parseGoal(goalCaloriesText, 20000);
    const protein = parseGoal(goalProteinText, 1000);

    if (!calories.ok || !protein.ok) {
      Alert.alert(
        'Check the numbers',
        'Goals must be whole numbers above 0. Leave a box empty for no goal.'
      );
      return;
    }

    setSavingGoals(true);

    try {
      const saved = await saveGoals(calories.value, protein.value);

      if (!saved) {
        Alert.alert(
          'Could not save goals',
          'Your goals were not saved. Check the user_goals table exists in Supabase and that you are online.'
        );
        return;
      }

      setGoals({
        calorie_goal: calories.value,
        protein_goal_g: protein.value,
      });
      setShowGoalsForm(false);

    } finally {
      setSavingGoals(false);
    }
  }

  // Shows a progress bar under a daily total (or nothing if no goal is set)
  function renderGoalProgress(total: number, goal: number | null, unit: string) {

    // No goal set, or the day has not finished loading
    if (goal === null || dayStatus !== 'ready') return null;

    const progress = goalProgress(total, goal, unit);

    return (
      <View style={{ marginTop: 8 }}>

        {/* The grey bar behind */}
        <View
          style={{
            height: 8,
            borderRadius: 4,
            backgroundColor: '#88888844',
            overflow: 'hidden',
          }}
        >
          {/* The coloured part: green while under the goal, red when over */}
          <View
            style={{
              height: 8,
              width: `${progress.percent}%`,
              backgroundColor: progress.over ? '#d32f2f' : '#2e7d32',
            }}
          />
        </View>

        <Text style={{ fontSize: 12, marginTop: 4 }}>
          {progress.label}
        </Text>

      </View>
    );
  }

  // What to show in a total box: dots while loading, a dash on error
  function totalText(value: number, unit: string) {
    if (dayStatus === 'loading') return '…';
    if (dayStatus === 'error') return '—';
    return `${Math.round(value)} ${unit}`;
  }


  // --------------------------------------------------
  // NEW: FORGOT PASSWORD
  // --------------------------------------------------

  // Step 1: ask for a code to be emailed
  async function handleSendCode() {

    if (resetBusy) return;

    const trimmed = email.trim();

    if (trimmed === '') {
      Alert.alert('Email needed', 'Please enter your email address.');
      return;
    }

    setResetBusy(true);

    try {
      const sent = await sendPasswordResetCode(trimmed);

      if (sent) {
        setAuthMode('enter-code');
      } else {
        Alert.alert(
          'Could not send the code',
          'Check the email address, wait a minute, and try again.'
        );
      }

    } finally {
      setResetBusy(false);
    }
  }

  // Step 2: check the code and set the new password
  async function handleResetPassword() {

    if (resetBusy) return;

    if (resetCode.trim() === '') {
      Alert.alert('Code needed', 'Enter the code from the email.');
      return;
    }

    // Supabase's default minimum password length is 6
    if (newPassword.length < 6) {
      Alert.alert('Password too short', 'Use at least 6 characters.');
      return;
    }

    setResetBusy(true);

    try {
      const result = await resetPasswordWithCode(
        email.trim(),
        resetCode.trim(),
        newPassword
      );

      if (result === 'bad-code') {
        Alert.alert(
          'Code not accepted',
          'The code may be wrong or expired. You can ask for a new one.'
        );
        return;
      }

      // Either way we are now logged in (the code worked)
      setLoggedIn(true);
      setAuthMode('login');
      setResetCode('');
      setNewPassword('');
      setPassword('');

      if (result === 'ok') {
        Alert.alert('Password changed', 'You are now logged in.');
      } else {
        Alert.alert(
          'Logged in, but...',
          'The code worked, but your new password was not saved. Try again from the login screen.'
        );
      }

    } finally {
      setResetBusy(false);
    }
  }


  // --------------------------------------------------
  // NEW: EDIT A MEAL IN THE DIARY
  // --------------------------------------------------

  // Opens the card for editing and fills the boxes with the current values
  function startEditing(meal: SavedMeal) {
    setEditingMealId(meal.id);
    setEditName(meal.food_name);
    setEditCalories(String(Math.round(meal.calories)));
    // Protein keeps one decimal place, e.g. 12.5
    setEditProtein(String(Math.round(meal.protein_g * 10) / 10));
    // The picker starts on the time the meal currently has
    setEditEatenAt(new Date(meal.eaten_at));
  }

  // Closes the edit form without saving anything
  function cancelEditing() {
    setEditingMealId(null);
    setEditName('');
    setEditCalories('');
    setEditProtein('');
  }

  // Checks the typed values, saves them, then refreshes the screen
  async function handleSaveEdit(meal: SavedMeal) {

    // Prevents saving twice
    if (savingEdit) return;

    // CHECK 1: the name must not be empty
    const name = editName.trim();
    if (name === '') {
      Alert.alert('Name needed', 'Please enter a name for the meal.');
      return;
    }

    // CHECK 2: calories and protein must be numbers of 0 or more.
    // Number('') is 0, so empty boxes are rejected separately.
    // Some keyboards type a comma for the decimal point, so swap it for a dot.
    const caloriesText = editCalories.trim().replace(',', '.');
    const proteinText = editProtein.trim().replace(',', '.');
    const calories = Number(caloriesText);
    const protein = Number(proteinText);

    if (
      caloriesText === '' || proteinText === '' ||
      !Number.isFinite(calories) || !Number.isFinite(protein) ||
      calories < 0 || protein < 0
    ) {
      Alert.alert(
        'Check the numbers',
        'Calories and protein must be numbers of 0 or more.'
      );
      return;
    }

    // CHECK 3: the meal cannot have been eaten in the future.
    // One minute of slack covers a picker value set to "right now".
    if (editEatenAt.getTime() > Date.now() + 60 * 1000) {
      Alert.alert('Check the time', 'A meal cannot be eaten in the future.');
      return;
    }

    // Was the time actually changed? Comparing getTime() (milliseconds)
    // is the reliable way to compare two Dates.
    const timeChanged =
      editEatenAt.getTime() !== new Date(meal.eaten_at).getTime();

    setSavingEdit(true);

    try {
      const updated = await updateMeal(meal.id, {
        food_name: name,
        calories,
        protein_g: protein,
        // Only send the time when it was changed
        ...(timeChanged && { eaten_at: editEatenAt.toISOString() }),
      });

      if (!updated) {
        Alert.alert(
          'Could not save',
          'Your changes were not saved. If this keeps happening, the database may not allow editing yet.'
        );
        return;
      }

      // Close the form
      cancelEditing();

      if (timeChanged && !isSameDay(editEatenAt, selectedDate)) {

        // The meal moved to a different day, so show that day instead.
        // Changing selectedDate makes the effect reload the totals and diary.
        // We copy the NEW day but keep the current time of day, so the
        // forward arrow can still reach today.
        const newDay = new Date();
        newDay.setFullYear(
          editEatenAt.getFullYear(),
          editEatenAt.getMonth(),
          editEatenAt.getDate()
        );
        setSelectedDate(newDay);

      } else {

        // Same day: reload everything that showed this meal
        await refreshDay();
      }

      await loadSavedMeals();   // updates the result under the photo too

    } finally {
      setSavingEdit(false);
    }
  }


  // --------------------------------------------------
  // NEW: DELETE A MEAL FROM THE DIARY
  // --------------------------------------------------

  function handleDeleteMeal(meal: SavedMeal) {

    // Ask first, because a deleted meal cannot be brought back
    Alert.alert(
      'Delete this meal?',
      `"${meal.food_name}" (${Math.round(meal.calories)} kcal) will be removed from your diary.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {

            setDeletingMealId(meal.id);

            try {
              const deleted = await deleteMeal(meal.id);

              if (!deleted) {
                Alert.alert(
                  'Could not delete',
                  'The meal was not deleted. If this keeps happening, the database may not allow deleting yet.'
                );
                return;
              }

              // Reload everything that showed this meal
              await refreshDay();

              // Rebuilds the photo gallery results from the database,
              // so the deleted meal's result disappears there too
              await loadSavedMeals();

            } finally {
              // Runs whether the delete worked or not
              setDeletingMealId(null);
            }
          },
        },
      ]
    );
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

        // NEW: Recalculate totals and diary after saving the meal
        await refreshDay();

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

        {/* App heading, with the Goals and Log out buttons */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <Text style={{ fontSize: 24, fontWeight: 'bold', flexShrink: 1 }}>
            CalorieTracker
          </Text>

          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Button title="Goals" onPress={openGoalsForm} />
            <Button title="Log out" color="#d32f2f" onPress={handleLogout} />
          </View>
        </View>

        <Text style={{ marginBottom: 12 }}>
          Welcome back! You're logged in.
        </Text>


        {/* ------------------------------------------ */}
        {/* NEW: DAILY GOALS FORM (opened by Goals)    */}
        {/* ------------------------------------------ */}

        {showGoalsForm && (
          <View
            style={{
              padding: 12,
              borderWidth: 1,
              borderColor: '#888888',
              borderRadius: 10,
              marginBottom: 12,
            }}
          >
            <Text style={{ fontWeight: 'bold' }}>Daily goals</Text>
            <Text style={{ fontSize: 12, marginTop: 2 }}>
              Leave a box empty for no goal.
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>

              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13 }}>Calories (kcal)</Text>
                <TextInput
                  value={goalCaloriesText}
                  onChangeText={setGoalCaloriesText}
                  keyboardType="number-pad"
                  placeholder="e.g. 2000"
                  placeholderTextColor="#AAAAAA"
                  style={editInputStyle}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13 }}>Protein (g)</Text>
                <TextInput
                  value={goalProteinText}
                  onChangeText={setGoalProteinText}
                  keyboardType="number-pad"
                  placeholder="e.g. 120"
                  placeholderTextColor="#AAAAAA"
                  style={editInputStyle}
                />
              </View>

            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 8,
              }}
            >
              <Button
                title="Cancel"
                onPress={() => setShowGoalsForm(false)}
                disabled={savingGoals}
              />
              <Button
                title={savingGoals ? 'Saving...' : 'Save goals'}
                onPress={handleSaveGoals}
                disabled={savingGoals}
              />
            </View>
          </View>
        )}


        {/* ------------------------------------------ */}
        {/* NEW: DATE NAVIGATION  (◀ Today ▶)          */}
        {/* ------------------------------------------ */}

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          {/* Go back one day */}
          <Button title="◀" onPress={() => changeDay(-1)} />

          {/* Shows "Today", "Yesterday" or the date */}
          <Text style={{ fontSize: 16, fontWeight: 'bold' }}>
            {formatDayLabel(selectedDate)}
          </Text>

          {/* Go forward one day (disabled when already on today) */}
          <Button
            title="▶"
            onPress={() => changeDay(1)}
            disabled={isSameDay(selectedDate, new Date())}
          />
        </View>


        {/* ------------------------------------------ */}
        {/* NEW: ERROR MESSAGE if the day could not load */}
        {/* ------------------------------------------ */}

        {dayStatus === 'error' && (
          <View
            style={{
              padding: 12,
              borderWidth: 1,
              borderColor: '#d32f2f',
              borderRadius: 10,
              marginBottom: 12,
            }}
          >
            <Text style={{ fontWeight: 'bold' }}>
              Couldn't load your meals
            </Text>
            <Text style={{ marginTop: 4 }}>
              Check your internet connection and try again.
            </Text>
            <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
              <Button title="Try again" onPress={() => refreshDay(selectedDate, true)} />
            </View>
          </View>
        )}


        {/* ------------------------------------------ */}
        {/* CALORIE AND PROTEIN TOTALS FOR THE DAY     */}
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
              {isSameDay(selectedDate, new Date()) ? "Today's Calories" : 'Calories'}
            </Text>

            <Text
              style={{
                fontSize: 24,
                fontWeight: 'bold',
                marginTop: 6,
              }}
            >
              {totalText(dailyTotals.calories, 'kcal')}
            </Text>

            {/* NEW: progress towards the daily calorie goal */}
            {renderGoalProgress(dailyTotals.calories, goals.calorie_goal, 'kcal')}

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
              {isSameDay(selectedDate, new Date()) ? "Today's Protein" : 'Protein'}
            </Text>

            <Text
              style={{
                fontSize: 24,
                fontWeight: 'bold',
                marginTop: 6,
              }}
            >
              {totalText(dailyTotals.protein_g, 'g')}
            </Text>

            {/* NEW: progress towards the daily protein goal */}
            {renderGoalProgress(dailyTotals.protein_g, goals.protein_goal_g, 'g')}

          </View>

        </View>


        {/* Food diary for the selected day */}
        <Text
          style={{
            fontSize: 20,
            fontWeight: 'bold',
            marginBottom: 12,
          }}
        >
          {isSameDay(selectedDate, new Date())
            ? "Today's Food Diary"
            : `Food Diary – ${formatDayLabel(selectedDate)}`}
        </Text>

        {todayMeals.length === 0 && dayStatus !== 'ready' ? (

          // Still loading, or failed: never claim "no meals" here
          <Text style={{ marginBottom: 20 }}>
            {dayStatus === 'loading'
              ? 'Loading your meals...'
              : 'Your meals could not be loaded.'}
          </Text>

        ) : todayMeals.length === 0 ? (
          <Text style={{ marginBottom: 20 }}>
            {isSameDay(selectedDate, new Date())
              ? 'No meals recorded today.'
              : 'No meals recorded on this day.'}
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
                {editingMealId === meal.id ? (

                  // ---------- EDIT MODE: text boxes ----------
                  <View>

                    <Text style={{ fontSize: 13 }}>Name</Text>
                    <TextInput
                      value={editName}
                      onChangeText={setEditName}
                      style={editInputStyle}
                    />

                    {/* Calories and protein side by side */}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>

                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13 }}>Calories (kcal)</Text>
                        <TextInput
                          value={editCalories}
                          onChangeText={setEditCalories}
                          keyboardType="decimal-pad"
                          style={editInputStyle}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13 }}>Protein (g)</Text>
                        <TextInput
                          value={editProtein}
                          onChangeText={setEditProtein}
                          keyboardType="decimal-pad"
                          style={editInputStyle}
                        />
                      </View>

                    </View>

                    {/* NEW: When the meal was eaten (native picker) */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 8,
                      }}
                    >
                      <Text style={{ fontSize: 13 }}>When eaten</Text>

                      <DateTimePicker
                        value={editEatenAt}
                        mode="datetime"
                        display="compact"
                        locale="en-GB"
                        maximumDate={new Date()}
                        onChange={(_event, date) => {
                          // date is undefined if the user cancels
                          if (date) setEditEatenAt(date);
                        }}
                      />
                    </View>

                    {/* Cancel / Save */}
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'flex-end',
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      <Button
                        title="Cancel"
                        onPress={cancelEditing}
                        disabled={savingEdit}
                      />
                      <Button
                        title={savingEdit ? 'Saving...' : 'Save'}
                        onPress={() => handleSaveEdit(meal)}
                        disabled={savingEdit}
                      />
                    </View>

                  </View>

                ) : (

                  // ---------- NORMAL MODE: the meal as before ----------
                  <View>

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

                    {/* NEW: Edit and Delete buttons.
                        Both are disabled while any edit or delete is in progress. */}
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'flex-end',
                        gap: 8,
                        marginTop: 4,
                      }}
                    >
                      <Button
                        title="Edit"
                        onPress={() => startEditing(meal)}
                        disabled={deletingMealId !== null || editingMealId !== null}
                      />
                      <Button
                        title={deletingMealId === meal.id ? 'Deleting...' : 'Delete'}
                        color="#d32f2f"
                        onPress={() => handleDeleteMeal(meal)}
                        disabled={deletingMealId !== null || editingMealId !== null}
                      />
                    </View>

                  </View>

                )}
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

  // NEW: the two forgot-password screens use the same style as login
  if (authMode !== 'login') {

    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: 24,
        }}
      >

        <Text style={{ fontSize: 28, marginBottom: 12 }}>
          Reset password
        </Text>

        {authMode === 'request-code' ? (

          // ---------- STEP 1: ask for a code ----------
          <View>

            <Text style={{ marginBottom: 16 }}>
              Enter your email address and we will email you a code.
            </Text>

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
                marginBottom: 16,
                color: colors.text,
              }}
            />

            <Button
              title={resetBusy ? 'Sending...' : 'Send code'}
              onPress={handleSendCode}
              disabled={resetBusy}
            />

          </View>

        ) : (

          // ---------- STEP 2: enter the code and a new password ----------
          <View>

            <Text style={{ marginBottom: 16 }}>
              We sent a code to {email.trim()}. Enter it below and choose a
              new password.
            </Text>

            <TextInput
              placeholder="Code from the email"
              placeholderTextColor="#AAAAAA"
              autoCapitalize="none"
              keyboardType="number-pad"
              value={resetCode}
              onChangeText={setResetCode}
              style={{
                borderWidth: 1,
                borderColor: '#888888',
                padding: 12,
                marginBottom: 12,
                color: colors.text,
              }}
            />

            <TextInput
              placeholder="New password (6+ characters)"
              placeholderTextColor="#AAAAAA"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              style={{
                borderWidth: 1,
                borderColor: '#888888',
                padding: 12,
                marginBottom: 16,
                color: colors.text,
              }}
            />

            <Button
              title={resetBusy ? 'Saving...' : 'Change password'}
              onPress={handleResetPassword}
              disabled={resetBusy}
            />

            <View style={{ marginTop: 12 }}>
              <Button
                title="Send a new code"
                onPress={() => setAuthMode('request-code')}
                disabled={resetBusy}
              />
            </View>

          </View>

        )}

        <View style={{ marginTop: 12 }}>
          <Button
            title="Back to log in"
            onPress={() => setAuthMode('login')}
            disabled={resetBusy}
          />
        </View>

      </View>
    );
  }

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
          color: colors.text,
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
          color: colors.text,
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

      {/* NEW: starts the forgot-password flow (hidden until the switch
          PASSWORD_RECOVERY_ENABLED above is turned on) */}
      {PASSWORD_RECOVERY_ENABLED && (
        <View style={{ marginTop: 12 }}>
          <Button
            title="Forgot password?"
            onPress={() => setAuthMode('request-code')}
          />
        </View>
      )}

    </View>
  );
}
