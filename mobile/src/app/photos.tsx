// PHOTOS TAB: the photo gallery (newest first) with the Analyse buttons.
// Pull down on the list to check for new photos.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, FlatList, Image, RefreshControl, View } from 'react-native';

import { showAlert } from '@/lib/show-alert';
import { useFocusEffect } from 'expo-router';

import { Text } from '@/components/app-text';
import { useScreenPadding } from '@/components/screen';
import {
  analysePhoto,
  getSavedMeals,
  saveMeal,
  supabase,
} from '@/lib/supabase';
import type { Photo, PhotoAnalysis } from '@/lib/types';

export default function PhotosScreen() {

  // The padding that keeps the list clear of the notch and the tab bar
  const padding = useScreenPadding();

  // The photos returned by Supabase (the list-photos function sorts them newest first)
  const [photos, setPhotos] = useState<Photo[]>([]);

  // 'loading' = first load, 'error' = the request failed, 'ready' = loaded
  const [status, setStatus] =
    useState<'loading' | 'error' | 'ready'>('loading');

  // True while the user's pull-down refresh is running
  const [refreshing, setRefreshing] = useState(false);

  // AI results for each photo, keyed by the photo's filename
  const [analyses, setAnalyses] = useState<Record<string, PhotoAnalysis>>({});

  // The photo currently being analysed (null = none)
  const [analysingPhoto, setAnalysingPhoto] = useState<string | null>(null);


  // --------------------------------------------------
  // LOAD PHOTOS FROM SUPABASE
  // --------------------------------------------------

  async function loadPhotos() {

    try {

      // Calls our secure list-photos Edge Function
      const { data, error } = await supabase.functions.invoke(
        'list-photos',
        { method: 'GET' }
      );

      if (error) {
        console.log('Photo loading error:', error.message);
        setStatus('error');
        return;
      }

      setPhotos(data?.photos ?? []);
      setStatus('ready');

    } catch {
      setStatus('error');
    }
  }


  // --------------------------------------------------
  // LOAD SAVED MEALS (the results shown under each photo)
  // --------------------------------------------------

  async function loadSavedMeals() {

    const meals = await getSavedMeals();

    // null means the request failed: keep the results already on screen
    if (meals === null) return;

    const savedAnalyses: Record<string, PhotoAnalysis> = {};

    // Meals come back newest first, so the first one we see for a
    // photo is the newest saved result for it
    for (const meal of meals) {
      // Meals added by hand without a photo have no filename: skip them
      if (!meal.photo_filename) continue;

      if (!savedAnalyses[meal.photo_filename]) {
        savedAnalyses[meal.photo_filename] = {
          food_name: meal.food_name,
          calories: Number(meal.calories),
          protein_g: Number(meal.protein_g),
          notes: meal.notes ?? '',
        };
      }
    }

    setAnalyses(savedAnalyses);
  }


  // Load everything once, when the tab first opens
  useEffect(() => {
    loadPhotos();
    loadSavedMeals();
  }, []);

  // Every time the user comes BACK to this tab, reload the saved results,
  // because they may have been edited or deleted on the Today tab.
  // The first focus is skipped because the effect above already loaded them.
  const firstFocus = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      loadSavedMeals();
    }, [])
  );

  // Called by pulling the list down
  async function handlePullRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([loadPhotos(), loadSavedMeals()]);
    } finally {
      setRefreshing(false);
    }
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
        showAlert('Analysis failed', 'Could not analyse this photo.');
        return;
      }

      // STEP 2: Display the AI result
      setAnalyses((previous) => ({
        ...previous,
        [filename]: result,
      }));

      // STEP 3: Save or update the meal in PostgreSQL.
      // (The Today tab reloads itself when you switch back to it.)
      const saved = await saveMeal(filename, result);

      if (saved) {
        showAlert(
          'Meal saved!',
          'Your calorie and protein estimates are saved.'
        );
      } else {
        showAlert(
          'Save failed',
          'Analysis worked, but the meal was not saved.'
        );
      }

    } catch (error) {

      console.log('Analysis error:', error);
      showAlert('Error', 'Something went wrong.');

    } finally {

      setAnalysingPhoto(null);
    }
  }


  // --------------------------------------------------
  // ONE PHOTO CARD
  // --------------------------------------------------

  function renderPhoto({ item: photo }: { item: Photo }) {

    return (
      <View style={{ marginBottom: 24 }}>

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
        <Text numberOfLines={1} style={{ fontSize: 12, marginBottom: 10 }}>
          {photo.name}
        </Text>

        {/* Button to analyse the photo using OpenAI */}
        <Button
          title={analysingPhoto === photo.name ? 'Analysing...' : 'Analyse Photo'}
          onPress={() => handleAnalysePhoto(photo.name)}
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
            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 10 }}>
              {analyses[photo.name].food_name}
            </Text>

            <Text style={{ fontSize: 16, marginBottom: 6 }}>
              🔥 {analyses[photo.name].calories} kcal
            </Text>

            <Text style={{ fontSize: 16, marginBottom: 10 }}>
              💪 {analyses[photo.name].protein_g} g protein
            </Text>

            <Text style={{ fontSize: 13, opacity: 0.8 }}>
              {analyses[photo.name].notes}
            </Text>
          </View>
        )}

      </View>
    );
  }


  // --------------------------------------------------
  // WHAT TO SHOW WHEN THERE ARE NO PHOTOS
  // --------------------------------------------------

  function renderEmpty() {

    if (status === 'loading') {
      return <Text>Loading your photos...</Text>;
    }

    if (status === 'error') {
      return (
        <View>
          <Text style={{ fontWeight: 'bold' }}>Couldn't load your photos</Text>
          <Text style={{ marginTop: 4 }}>
            Check your internet connection and try again.
          </Text>
          <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
            <Button
              title="Try again"
              onPress={() => {
                setStatus('loading');
                loadPhotos();
              }}
            />
          </View>
        </View>
      );
    }

    return <Text>No photos yet. Pull down to check again.</Text>;
  }


  return (
    <FlatList
      data={photos}
      keyExtractor={(photo) => photo.name}
      renderItem={renderPhoto}
      // Tells the list to redraw when these change
      extraData={[analyses, analysingPhoto]}
      contentContainerStyle={padding}
      ListHeaderComponent={
        <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 16 }}>
          Photos
        </Text>
      }
      ListEmptyComponent={renderEmpty()}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} />
      }
    />
  );
}
