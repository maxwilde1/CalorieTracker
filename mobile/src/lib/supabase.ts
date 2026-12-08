// Allows Supabase to save login sessions on your phone
import AsyncStorage from '@react-native-async-storage/async-storage';

// Detects whether the app is running on a phone
import { AppState } from 'react-native';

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
    return [];
  }

  // Retrieves this user's meals, newest first
  const { data, error } = await supabase
    .from('meals')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.log('Load meals error:', error.message);
    return [];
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
    return [];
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
