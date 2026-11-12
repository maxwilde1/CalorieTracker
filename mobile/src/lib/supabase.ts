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
