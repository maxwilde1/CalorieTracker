// Allows Supabase to save login sessions on your phone
import AsyncStorage from '@react-native-async-storage/async-storage';

// Detects whether the app is running on a phone
import { AppState } from 'react-native';

// The shape of the person's details (weight, age and so on)
import type { Profile, Sex } from '@/lib/calories';

// Adds URL compatibility for React Native
import 'react-native-url-polyfill/auto';

// Imports the function used to connect to Supabase
import { createClient } from '@supabase/supabase-js';

// The URL of your Supabase project
const supabaseUrl = 'https://hwddccoutsqxadvmknee.supabase.co';

// Your public Supabase API key (NOT your secret key)
const supabaseKey = 'sb_publishable_GuGZiekBM5YsIa7eeYOEsQ_06Hnen9i';

// Creates the Supabase connection and configures login persistence
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    // Saves the login session on the device
    storage: AsyncStorage,

    // Automatically refreshes expired access tokens
    autoRefreshToken: true,

    // Keeps the user logged in after restarting the app
    persistSession: true,

    // Prevents Supabase from looking for login details in a browser URL
    detectSessionInUrl: false,
  },
});

// Refreshes authentication tokens while the app is active
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});




// Tests whether the app can communicate with Supabase
export async function testSupabaseConnection() {

  // Requests the list of storage buckets
  const { data, error } = await supabase.storage.listBuckets();

  // Checks whether Supabase returned an error
  if (error) {
    console.log('Supabase error:', error.message);
  } else {
    console.log('Supabase connected!', data);
  }
}








 // Logs a user into Supabase using their email and password
export async function loginUser(email: string, password: string) {

  // Sends the login details to Supabase Authentication
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email,
    password: password,
  });

  // Checks whether the login failed
  if (error) {
    console.log('Login failed:', error.message);
    return false;
  }

  // Confirms the user successfully logged in
  console.log('Login successful!');
  return true;
}




// Tests our list-photos Edge Function
export async function testListPhotos() {

  // Calls the deployed Supabase Edge Function
  // Supabase automatically includes the current login session
  const { data, error } = await supabase.functions.invoke('list-photos', {
    method: 'GET',
  });

  // Displays any error in the Expo terminal
  if (error) {
    console.log('List photos error:', error.message);
    return;
  }

// Logs filenames without exposing temporary access tokens
console.log(
  'Photo filenames:',
  data?.photos?.map((photo: { name: string }) => photo.name)
);
}









// Sends a food photo to our AI analysis Edge Function
export async function analysePhoto(filename: string) {

  // Calls the Supabase function using our logged-in session
  const { data, error } = await supabase.functions.invoke(
    'analyse-photo',
    {
      method: 'POST',
      body: { filename },
    }
  );

  // Handles errors from Supabase
  if (error) {
    console.log('Photo analysis failed:', error.message);
    return null;
  }

  // Returns the AI's nutrition estimate
  return data?.analysis ?? null;
}




// Saves an AI-analysed meal to our Supabase database
export async function saveMeal(
  filename: string,
  analysis: {
    food_name: string;
    calories: number;
    protein_g: number;
    notes: string;
  }
) {

  // Gets the currently authenticated user
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot save meal: user not logged in');
    return false;
  }


// Saves a new meal or updates an existing one
const { error } = await supabase
  .from('meals')
  .upsert( //=update+insert
    {
      user_id: user.id,
      photo_filename: filename,
      food_name: analysis.food_name,
      calories: analysis.calories,
      protein_g: analysis.protein_g,
      notes: analysis.notes,
    },
    {
      // These columns uniquely identify a meal's photo
      onConflict: 'user_id,photo_filename',
    }
  );


  // Checks whether the database accepted the meal
  if (error) {
    console.log('Save meal error:', error.message);
    return false;
  }

  console.log('Meal saved successfully!');
  return true;
}










// Retrieves previously saved meals for the logged-in user
export async function getSavedMeals() {

  // Gets the current authenticated user
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot load meals: user not logged in');
    return null;
  }

  // Retrieves this user's meals, newest first
  const { data, error } = await supabase
    .from('meals')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.log('Load meals error:', error.message);
    return null;   // null = the request FAILED (an empty list = no meals)
  }

  return data ?? [];
}






 // Calculates calories and protein for a selected day
export async function getDailyTotals(date: Date = new Date()) {

  // Start of the selected day (local time)
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  // Start of the following day
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  // Get meals eaten during the selected day
  const { data, error } = await supabase
    .from('meals')
    .select('calories, protein_g')
    .gte('eaten_at', start.toISOString())
    .lt('eaten_at', end.toISOString());

  if (error) {
    console.log('Daily totals error:', error.message);
    return null;
  }

  // Add together the calories and protein
  const totals = (data ?? []).reduce(
    (total, meal) => ({
      calories: total.calories + Number(meal.calories),
      protein_g: total.protein_g + Number(meal.protein_g),
    }),
    { calories: 0, protein_g: 0 }
  );

  return totals;
}





// Retrieves meals eaten on a particular day
export async function getMealsByDate(date: Date = new Date()) {

  // Find the start of the selected day
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  // Find the start of the following day
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  // Retrieve meals for this day, newest first
  const { data, error } = await supabase
    .from('meals')
    .select('*')
    .gte('eaten_at', start.toISOString())
    .lt('eaten_at', end.toISOString())
    .order('eaten_at', { ascending: false });

  if (error) {
    console.log('Food diary error:', error.message);
    return null;   // null = the request FAILED (an empty list = a day with no meals)
  }

  return data ?? [];
}


// --------------------------------------------------
// DELETE A MEAL
// --------------------------------------------------

// Deletes one meal from the database, using its unique id.
// Returns true if a row was really deleted, otherwise false.
export async function deleteMeal(id: string) {

  // .select() at the end asks Supabase to send back the rows it deleted.
  // We need that because Row Level Security can block a delete WITHOUT
  // giving an error - it just deletes zero rows.
  const { data, error } = await supabase
    .from('meals')
    .delete()
    .eq('id', id)
    .select('id');

  // The database reported a problem
  if (error) {
    console.log('Delete meal error:', error.message);
    return false;
  }

  // No error, but nothing was deleted (most likely a missing
  // DELETE policy in Supabase, or the meal no longer exists)
  if (!data || data.length === 0) {
    console.log('Delete meal: no rows deleted (check the delete policy)');
    return false;
  }

  console.log('Meal deleted successfully!');
  return true;
}


// --------------------------------------------------
// EDIT A MEAL
// --------------------------------------------------

// Changes the name, calories and protein of one meal (found by its id),
// and optionally the time it was eaten.
// Returns true if a row was really updated, otherwise false.
export async function updateMeal(
  id: string,
  changes: {
    food_name: string;
    calories: number;
    protein_g: number;
    // Optional: a timestamp text such as '2026-12-07T13:30:00.000Z'.
    // The ? means "this may be left out".
    eaten_at?: string;
  }
) {

  // We only send the fields being changed, so the other columns
  // (photo_filename, notes ...) stay exactly as they were.
  const fields: {
    food_name: string;
    calories: number;
    protein_g: number;
    eaten_at?: string;
  } = {
    food_name: changes.food_name,
    calories: changes.calories,
    protein_g: changes.protein_g,
  };

  // eaten_at is only included when a new time was given,
  // so an unchanged time is never touched.
  if (changes.eaten_at) {
    fields.eaten_at = changes.eaten_at;
  }

  // .select('id') returns the updated rows, so we can tell whether
  // anything really changed (Row Level Security can block an update
  // without raising an error, just like a delete).
  const { data, error } = await supabase
    .from('meals')
    .update(fields)
    .eq('id', id)
    .select('id');

  if (error) {
    console.log('Update meal error:', error.message);
    return false;
  }

  if (!data || data.length === 0) {
    console.log('Update meal: no rows updated (check the update policy)');
    return false;
  }

  console.log('Meal updated successfully!');
  return true;
}


// --------------------------------------------------
// LOG OUT
// --------------------------------------------------

// Ends the login session. Returns true if it worked.
export async function logoutUser() {

  const { error } = await supabase.auth.signOut();

  if (error) {
    console.log('Logout error:', error.message);
    return false;
  }

  console.log('Logged out');
  return true;
}


// --------------------------------------------------
// DAILY GOALS (calories and protein)
// --------------------------------------------------

// The two goals. null means "no goal set".
export type Goals = {
  calorie_goal: number | null;
  protein_goal_g: number | null;
};

// Loads this user's goals.
// Returns null if the request FAILED, or a Goals object (with null values
// if the user has not set any goals yet).
export async function getGoals(): Promise<Goals | null> {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot load goals: user not logged in');
    return null;
  }

  // maybeSingle() returns one row, or null (without an error)
  // when the user has not saved any goals yet
  const { data, error } = await supabase
    .from('user_goals')
    .select('calorie_goal, protein_goal_g')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.log('Load goals error:', error.message);
    return null;
  }

  return {
    calorie_goal: data?.calorie_goal ?? null,
    protein_goal_g: data?.protein_goal_g ?? null,
  };
}

// Saves this user's goals (one row per user). Returns true if it worked.
export async function saveGoals(
  calorie_goal: number | null,
  protein_goal_g: number | null
) {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot save goals: user not logged in');
    return false;
  }

  // upsert = insert the row the first time, update it afterwards.
  // user_id is the primary key, so each user can only have one row.
  const { data, error } = await supabase
    .from('user_goals')
    .upsert(
      {
        user_id: user.id,
        calorie_goal,
        protein_goal_g,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('user_id');

  if (error) {
    console.log('Save goals error:', error.message);
    return false;
  }

  if (!data || data.length === 0) {
    console.log('Save goals: no rows saved (check the policies)');
    return false;
  }

  return true;
}


// --------------------------------------------------
// ADD A MEAL BY HAND (photo, title, description, calories)
// --------------------------------------------------

// What the "Add a meal" form sends. Anything left out (null or '') is
// estimated by OpenAI on the server. Numbers that ARE given are kept exactly.
export type AddMealInput = {
  title: string;
  description: string;
  calories: number | null;
  protein_g: number | null;
  image_base64: string | null;   // a JPEG as base64 text
  eaten_at: string;              // when it was eaten (ISO text)
};

export type AddMealResult =
  | {
      ok: true;
      meal: {
        id: string;
        food_name: string;
        calories: number;
        protein_g: number;
        eaten_at: string;
      };
      calories_estimated: boolean;   // true if OpenAI worked the calories out
      protein_estimated: boolean;
    }
  | { ok: false; message: string };

// Sends the meal to the add-meal Edge Function, which saves it
export async function addMeal(input: AddMealInput): Promise<AddMealResult> {

  const { data, error } = await supabase.functions.invoke('add-meal', {
    method: 'POST',
    body: input,
  });

  if (error) {
    console.log('Add meal failed:', error.message);

    let message =
      'Could not add the meal. Check your internet connection and try again.';

    // When the server answers with an error, its own explanation is in
    // error.context (a Response object). Show that to the person.
    try {
      const response = (error as { context?: Response }).context;
      const body = response ? await response.json() : null;
      if (body?.error) message = String(body.error);
    } catch {
      // keep the general message
    }

    return { ok: false, message };
  }

  return {
    ok: true,
    meal: data.meal,
    calories_estimated: !!data.calories_estimated,
    protein_estimated: !!data.protein_estimated,
  };
}


// --------------------------------------------------
// PROFILE (weight, age, height, sex, usual activity)
// --------------------------------------------------

// Loads this user's details. Returns null if the request FAILED, or a
// Profile (with null values if nothing has been saved yet).
export async function getProfile(): Promise<Profile | null> {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot load profile: user not logged in');
    return null;
  }

  const { data, error } = await supabase
    .from('user_profile')
    .select('weight_kg, age, height_cm, sex, activity_level')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.log('Load profile error:', error.message);
    return null;
  }

  return {
    weight_kg: data?.weight_kg == null ? null : Number(data.weight_kg),
    age: data?.age == null ? null : Number(data.age),
    height_cm: data?.height_cm == null ? null : Number(data.height_cm),
    sex: (data?.sex as Sex | null | undefined) ?? null,
    activity_level:
      data?.activity_level == null ? null : Number(data.activity_level),
  };
}

// Saves this user's details (one row per user). Returns true if it worked.
export async function saveProfile(profile: Profile) {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    console.log('Cannot save profile: user not logged in');
    return false;
  }

  const { data, error } = await supabase
    .from('user_profile')
    .upsert(
      {
        user_id: user.id,
        weight_kg: profile.weight_kg,
        age: profile.age,
        height_cm: profile.height_cm,
        sex: profile.sex,
        activity_level: profile.activity_level,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('user_id');

  if (error) {
    console.log('Save profile error:', error.message);
    return false;
  }

  if (!data || data.length === 0) {
    console.log('Save profile: no rows saved (check the policies)');
    return false;
  }

  return true;
}


// --------------------------------------------------
// ONE DAY'S ACTIVITY (nothing / light / average / higher / heavy)
// --------------------------------------------------

// Loads the activity level saved for one day ("2026-12-09").
// Returns the level (0 to 4), or null if none is saved or the request failed.
export async function getDailyActivity(day: string): Promise<number | null> {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) return null;

  const { data, error } = await supabase
    .from('daily_activity')
    .select('level')
    .eq('user_id', user.id)
    .eq('day', day)
    .maybeSingle();

  if (error) {
    console.log('Load daily activity error:', error.message);
    return null;
  }

  return data?.level == null ? null : Number(data.level);
}

// Saves the activity level for one day. Returns true if it worked.
export async function saveDailyActivity(day: string, level: number) {

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) return false;

  const { data, error } = await supabase
    .from('daily_activity')
    .upsert(
      {
        user_id: user.id,
        day,
        level,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,day' }
    )
    .select('user_id');

  if (error) {
    console.log('Save daily activity error:', error.message);
    return false;
  }

  return !!data && data.length > 0;
}


// --------------------------------------------------
// PASSWORD RECOVERY (with an emailed code)
// --------------------------------------------------

// Step 1: asks Supabase to email a recovery code to this address.
// Returns true if the request was accepted.
export async function sendPasswordResetCode(email: string) {

  const { error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    console.log('Send reset code error:', error.message);
    return false;
  }

  return true;
}

// Step 2: checks the emailed code, then sets the new password.
// Returns:
//   'ok'                - the password was changed (and the user is logged in)
//   'bad-code'          - the code was wrong or has expired
//   'password-not-saved' - the code worked but the new password was refused
export async function resetPasswordWithCode(
  email: string,
  code: string,
  newPassword: string
): Promise<'ok' | 'bad-code' | 'password-not-saved'> {

  // Checking a valid code also logs the user in
  const { error: verifyError } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: 'recovery',
  });

  if (verifyError) {
    console.log('Verify code error:', verifyError.message);
    return 'bad-code';
  }

  // Now that we are logged in, we are allowed to change the password
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    console.log('Update password error:', updateError.message);
    return 'password-not-saved';
  }

  return 'ok';
}


// --------------------------------------------------
// MEALS BETWEEN TWO DATES (used by the Summary tab)
// --------------------------------------------------

// Returns every meal eaten from `start` up to (but not including) `end`,
// as a list of { calories, protein_g, eaten_at }. The Summary tab adds
// them up per day itself, so one request covers a whole week or month.
// Returns null when the request FAILED (an empty list = no meals).
export async function getMealsInRange(start: Date, end: Date) {

  const { data, error } = await supabase
    .from('meals')
    .select('calories, protein_g, eaten_at')
    .gte('eaten_at', start.toISOString())
    .lt('eaten_at', end.toISOString())
    .order('eaten_at', { ascending: true });

  if (error) {
    console.log('Summary error:', error.message);
    return null;
  }

  // Supabase can return numeric columns as text, so the Summary tab
  // converts them with Number()
  return (data ?? []) as {
    calories: number | string;
    protein_g: number | string;
    eaten_at: string;
  }[];
}
