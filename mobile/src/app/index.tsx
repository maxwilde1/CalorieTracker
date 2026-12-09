// TODAY TAB: the food diary for one day, with date navigation,
// calorie / protein totals, goal progress bars, and Edit / Delete.
// (This used to be the whole logged-in app; the photos, goals and logout
// now have their own tabs.)

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, TextInput, Button, Pressable } from 'react-native';

import { showAlert } from '@/lib/show-alert';
import { useFocusEffect } from 'expo-router';

import { Text, useThemeColors } from '@/components/app-text';
// Date and time picker (the phone and the website each have their own version)
import { DateTimeField } from '@/components/date-time-field';
import { AddMealForm } from '@/components/add-meal-form';
import { Screen } from '@/components/screen';
import { useGoals } from '@/lib/goals-context';
import {
  ACTIVITY_LEVELS,
  DAY_ACTIVITY,
  DEFAULT_DAY_ACTIVITY,
  adjustmentText,
  dayAdjustments,
} from '@/lib/calories';
import { formatDayLabel, goalProgress, isSameDay, isoDay } from '@/lib/helpers';
import {
  deleteMeal,
  getDailyActivity,
  getDailyTotals,
  getMealsByDate,
  saveDailyActivity,
  updateMeal,
} from '@/lib/supabase';
import type { SavedMeal } from '@/lib/types';

export default function TodayScreen() {

  // --------------------------------------------------
  // REACT STATE
  // --------------------------------------------------

  // Colours for the current light or dark mode
  const colors = useThemeColors();

  // The daily goals and the person's details (loaded once for all the tabs)
  const { goals, profile } = useGoals();

  // How active the selected day was: an index into DAY_ACTIVITY
  // (0 Nothing, 1 Light, 2 Average, 3 Higher, 4 Heavy). Average is the default.
  const [dayActivity, setDayActivity] = useState(DEFAULT_DAY_ACTIVITY);

  // True once the user taps a choice, so a slow load never overwrites it
  const activityTouched = useRef(false);

  // True while the "Add a meal" form is open
  const [addingMeal, setAddingMeal] = useState(false);

  // Stores the calorie and protein totals for the selected day
  const [dailyTotals, setDailyTotals] = useState({
    calories: 0,
    protein_g: 0,
  });

  // Stores the food diary entries for the selected day
  // (the name todayMeals is kept, but it holds whichever day is selected)
  const [todayMeals, setTodayMeals] = useState<SavedMeal[]>([]);

  // Which day the diary and totals are showing (starts as today)
  const [selectedDate, setSelectedDate] = useState(new Date());

  // A "ref" stores a value that can change without re-drawing the screen.
  // We use it to remember which day is currently selected, so a slow
  // response for an old day can be ignored (see refreshDay).
  const selectedDateRef = useRef(selectedDate);

  // The id of the meal currently being deleted (null = none).
  // Used to stop the Delete button being pressed twice.
  const [deletingMealId, setDeletingMealId] = useState<string | null>(null);

  // Did the diary and totals load? 'loading', 'error' or 'ready'.
  // This lets the screen tell a FAILED request apart from an empty day.
  const [dayStatus, setDayStatus] =
    useState<'loading' | 'error' | 'ready'>('loading');

  // True while the user's pull-down refresh is running
  const [pulling, setPulling] = useState(false);

  // Editing a meal.
  // editingMealId is the meal whose card is open for editing (null = none).
  // The text boxes always hold TEXT, so the three values are strings
  // here and are converted to numbers when we save.
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCalories, setEditCalories] = useState('');
  const [editProtein, setEditProtein] = useState('');

  // The date and time being edited (a real Date, not text)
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
  // RELOAD TOTALS AND DIARY WHEN THE DAY CHANGES
  // --------------------------------------------------

  // The [selectedDate] list at the end means: "run this code when the
  // screen first opens, and again every time selectedDate changes".
  useEffect(() => {

    // Remember which day we are now showing
    selectedDateRef.current = selectedDate;

    // Clear the previous day straight away, so one day's numbers are
    // never shown under another day's label while we wait
    setTodayMeals([]);
    setDailyTotals({ calories: 0, protein_g: 0 });

    refreshDay(selectedDate, true);

    // Load the activity level saved for this day (Average if none is saved)
    setDayActivity(DEFAULT_DAY_ACTIVITY);
    activityTouched.current = false;
    const dayText = isoDay(selectedDate);

    getDailyActivity(dayText).then((level) => {
      // Ignore the answer if the user has moved to another day or tapped a choice
      if (
        level !== null &&
        !activityTouched.current &&
        isoDay(selectedDateRef.current) === dayText
      ) {
        setDayActivity(level);
      }
    });

  }, [selectedDate]);


  // --------------------------------------------------
  // RELOAD WHEN THE USER COMES BACK TO THIS TAB
  // --------------------------------------------------

  // All the tabs stay alive while you switch between them. So when you
  // analyse a photo on the Photos tab, this screen does not know about the
  // new meal. useFocusEffect runs each time this tab comes into view.
  // The first time is skipped, because the effect above already loaded it.
  const firstFocus = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refreshDay(selectedDateRef.current, false);
    }, [])
  );

  // Called by pulling the page down
  async function handlePullRefresh() {
    setPulling(true);
    try {
      await refreshDay(selectedDate, false);
    } finally {
      setPulling(false);
    }
  }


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
  // ACTIVITY FOR THE DAY
  // --------------------------------------------------

  // How many calories each choice adds or removes. These are worked out from
  // the person's details in Settings (see dayAdjustments in calories.ts).
  const { amounts: dayAmounts, personal: personalAmounts } = dayAdjustments(profile);

  // How many calories the chosen activity adds or removes for this day
  const calorieAdjustment = dayAmounts[dayActivity];

  // The calorie goal for the selected day (never below 0)
  const adjustedCalorieGoal =
    goals.calorie_goal === null
      ? null
      : Math.max(0, goals.calorie_goal + calorieAdjustment);

  // Called when one of the five activity buttons is tapped
  async function handleDayActivity(level: number) {

    if (level === dayActivity) return;

    const previous = dayActivity;
    const dayText = isoDay(selectedDate);

    // Show the change straight away, then save it
    activityTouched.current = true;
    setDayActivity(level);

    const saved = await saveDailyActivity(dayText, level);

    // If saving failed, go back to the old choice (unless the day changed)
    if (!saved && isoDay(selectedDateRef.current) === dayText) {
      setDayActivity(previous);
      showAlert(
        'Could not save',
        'Your activity for this day was not saved. Check the daily_activity table exists in Supabase and that you are online.'
      );
    }
  }


  // --------------------------------------------------
  // ADD A MEAL BY HAND
  // --------------------------------------------------

  // The time a new meal starts with: now if you are looking at today,
  // otherwise midday on the day you are looking at
  function newMealTime() {
    if (isSameDay(selectedDate, new Date())) return new Date();
    const midday = new Date(selectedDate);
    midday.setHours(12, 0, 0, 0);
    return midday;
  }

  // Called by the form after a meal is saved
  function handleMealAdded(eatenAt: Date) {
    setAddingMeal(false);

    if (!isSameDay(eatenAt, selectedDate)) {
      // The meal belongs to another day: show that day (the effect reloads it)
      setSelectedDate(eatenAt);
    } else {
      refreshDay(selectedDate, false);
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
      showAlert('Name needed', 'Please enter a name for the meal.');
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
      showAlert(
        'Check the numbers',
        'Calories and protein must be numbers of 0 or more.'
      );
      return;
    }

    // CHECK 3: the meal cannot have been eaten in the future.
    // One minute of slack covers a picker value set to "right now".
    if (editEatenAt.getTime() > Date.now() + 60 * 1000) {
      showAlert('Check the time', 'A meal cannot be eaten in the future.');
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
        showAlert(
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

    } finally {
      setSavingEdit(false);
    }
  }


  // --------------------------------------------------
  // NEW: DELETE A MEAL FROM THE DIARY
  // --------------------------------------------------

  function handleDeleteMeal(meal: SavedMeal) {

    // Ask first, because a deleted meal cannot be brought back
    showAlert(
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
                showAlert(
                  'Could not delete',
                  'The meal was not deleted. If this keeps happening, the database may not allow deleting yet.'
                );
                return;
              }

              // Reload everything that showed this meal
              await refreshDay();

            } finally {
              // Runs whether the delete worked or not
              setDeletingMealId(null);
            }
          },
        },
      ]
    );
  }



  return (
    <Screen refreshing={pulling} onRefresh={handlePullRefresh}>

      <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 12 }}>
        CalorieTracker
      </Text>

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
          {renderGoalProgress(dailyTotals.calories, adjustedCalorieGoal, 'kcal')}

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


      {/* ------------------------------------------ */}
      {/* ACTIVITY FOR THE DAY                        */}
      {/* ------------------------------------------ */}

      <View
        style={{
          padding: 12,
          borderWidth: 1,
          borderColor: '#888888',
          borderRadius: 12,
          marginBottom: 20,
        }}
      >
        <Text style={{ fontWeight: 'bold' }}>
          {isSameDay(selectedDate, new Date()) ? "Today's activity" : 'Activity on this day'}
        </Text>

        {/* The five choices. The small number is the calories added or removed. */}
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          {DAY_ACTIVITY.map((option, index) => {
            const selected = index === dayActivity;
            return (
              <Pressable
                key={option.name}
                onPress={() => handleDayActivity(index)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: selected ? '#257de0' : '#888888',
                  backgroundColor: selected ? '#257de022' : 'transparent',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: selected ? 'bold' : 'normal' }}>
                  {option.name}
                </Text>
                <Text style={{ fontSize: 10, marginTop: 2 }}>
                  {dayAmounts[index] > 0 ? `+${dayAmounts[index]}` : String(dayAmounts[index])}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={{ marginTop: 8 }}>
          {DAY_ACTIVITY[dayActivity].description}
        </Text>

        {/* A reminder of what "Average" means, based on the Settings level */}
        <Text style={{ fontSize: 12, marginTop: 6 }}>
          Average means a normal day for you
          {profile.activity_level !== null
            ? `, based on your usual activity in Settings (${profile.activity_level}: ${ACTIVITY_LEVELS[profile.activity_level].description}).`
            : '. Set your usual activity in Settings first.'}
          {' '}For example, if you usually work out for an hour every day and you
          did today, choose Average. Choose a higher or lower option only when
          the day was different from your usual.
          {personalAmounts
            ? ' The amounts are worked out from your details in Settings.'
            : ' Fill in "About you" in Settings to get amounts based on your own body.'}
        </Text>

        <Text style={{ fontSize: 12, marginTop: 6, fontWeight: 'bold' }}>
          {adjustedCalorieGoal === null
            ? 'Set a calorie goal in Settings to see it adjusted for the day.'
            : calorieAdjustment === 0
              ? `Calorie goal for this day: ${adjustedCalorieGoal} kcal (your usual goal)`
              : `Calorie goal for this day: ${adjustedCalorieGoal} kcal (${goals.calorie_goal} ${adjustmentText(calorieAdjustment)})`}
        </Text>
      </View>


      {/* ------------------------------------------ */}
      {/* ADD A MEAL (not photographed by the ESP32)  */}
      {/* ------------------------------------------ */}

      {addingMeal ? (
        <AddMealForm
          defaultEatenAt={newMealTime()}
          onSaved={handleMealAdded}
          onCancel={() => setAddingMeal(false)}
        />
      ) : (
        <View style={{ alignItems: 'flex-start', marginBottom: 20 }}>
          <Button title="+ Add a meal" onPress={() => setAddingMeal(true)} />
        </View>
      )}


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
        <View style={{ marginBottom: 20 }}>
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

                    <DateTimeField
                      value={editEatenAt}
                      onChange={setEditEatenAt}
                      maxDate={new Date()}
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
        </View>
      )}

    </Screen>
  );
}
