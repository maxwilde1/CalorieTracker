// SETTINGS TAB: about you (weight, age, activity), the daily goals and logging out.
// (The goals form used to be hidden behind a "Goals" button on the home screen.)

import { useEffect, useState } from 'react';
import { Button, Pressable, TextInput, View } from 'react-native';

import { showAlert } from '@/lib/show-alert';

import { Text, useThemeColors } from '@/components/app-text';
import { ActivitySlider } from '@/components/activity-slider';
import { Screen } from '@/components/screen';
import {
  ACTIVITY_LEVELS,
  LIMITS,
  MAX_ACTIVITY_LEVEL,
  activityMultiplier,
  estimateDailyCalories,
  isProfileComplete,
  type Profile,
  type Sex,
} from '@/lib/calories';
import { useGoals } from '@/lib/goals-context';
import { parseGoal } from '@/lib/helpers';
import { logoutUser, saveGoals, saveProfile, supabase } from '@/lib/supabase';

// Turns the text in a box into a number (or null if it is empty or not a number)
function toNumber(text: string) {
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '') return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export default function SettingsScreen() {

  const colors = useThemeColors();

  // The goals and the person's details, shared with the other tabs
  const { goals, setGoals, profile, setProfile } = useGoals();

  // The text boxes always hold TEXT, so the goals are strings here
  const [goalCaloriesText, setGoalCaloriesText] = useState('');
  const [goalProteinText, setGoalProteinText] = useState('');
  const [savingGoals, setSavingGoals] = useState(false);

  // "About you" form. Again the boxes hold TEXT; the slider holds a number.
  const [weightText, setWeightText] = useState('');
  const [ageText, setAgeText] = useState('');
  const [heightText, setHeightText] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [activityLevel, setActivityLevel] = useState(3);
  const [savingProfile, setSavingProfile] = useState(false);

  // The email address of whoever is logged in
  const [email, setEmail] = useState<string | null>(null);

  // Look of the text boxes (uses the light/dark text colour)
  const inputStyle = {
    borderWidth: 1,
    borderColor: '#888888',
    borderRadius: 6,
    padding: 8,
    marginTop: 4,
    color: colors.text,
  };

  // Fill the boxes with the saved goals. This runs when the screen opens
  // and again whenever the goals change (for example, once they finish loading).
  useEffect(() => {
    setGoalCaloriesText(goals.calorie_goal ? String(goals.calorie_goal) : '');
    setGoalProteinText(goals.protein_goal_g ? String(goals.protein_goal_g) : '');
  }, [goals.calorie_goal, goals.protein_goal_g]);

  // Fill the "About you" form with the saved details (when they load)
  useEffect(() => {
    setWeightText(profile.weight_kg !== null ? String(profile.weight_kg) : '');
    setAgeText(profile.age !== null ? String(profile.age) : '');
    setHeightText(profile.height_cm !== null ? String(profile.height_cm) : '');
    setSex(profile.sex);
    if (profile.activity_level !== null) setActivityLevel(profile.activity_level);
  }, [profile]);

  // What is typed in the form right now (the estimate updates as you type)
  const formProfile: Profile = {
    weight_kg: toNumber(weightText),
    age: toNumber(ageText),
    height_cm: toNumber(heightText),
    sex,
    activity_level: activityLevel,
  };
  const estimate = estimateDailyCalories(formProfile);

  // Look up who is logged in, once
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
    });
  }, []);


  // --------------------------------------------------
  // SAVE "ABOUT YOU"
  // --------------------------------------------------

  async function handleSaveProfile() {

    if (savingProfile) return;

    if (!isProfileComplete(formProfile)) {
      showAlert(
        'Check your details',
        `Weight ${LIMITS.weight_kg.min}-${LIMITS.weight_kg.max} kg, age ${LIMITS.age.min}-${LIMITS.age.max}, ` +
        `height ${LIMITS.height_cm.min}-${LIMITS.height_cm.max} cm, and choose male or female.`
      );
      return;
    }

    setSavingProfile(true);

    try {
      const saved = await saveProfile(formProfile);

      if (!saved) {
        showAlert(
          'Could not save',
          'Your details were not saved. Check the user_profile table exists in Supabase and that you are online.'
        );
        return;
      }

      // Share the saved details with the other tabs
      setProfile(formProfile);

      showAlert('Saved', 'Your details are saved.');

    } finally {
      setSavingProfile(false);
    }
  }


  // --------------------------------------------------
  // USE THE ESTIMATE AS THE CALORIE GOAL
  // --------------------------------------------------

  async function handleUseEstimate() {

    if (!estimate || savingGoals) return;

    setSavingGoals(true);

    try {
      // Only the calorie goal changes; the protein goal stays as it is
      const saved = await saveGoals(estimate.total, goals.protein_goal_g);

      if (!saved) {
        showAlert(
          'Could not save goal',
          'Your goal was not saved. Check you are online and try again.'
        );
        return;
      }

      setGoals({ calorie_goal: estimate.total, protein_goal_g: goals.protein_goal_g });
      setGoalCaloriesText(String(estimate.total));

      showAlert('Calorie goal updated', `Your calorie goal is now ${estimate.total} kcal.`);

    } finally {
      setSavingGoals(false);
    }
  }


  // --------------------------------------------------
  // SAVE THE GOALS
  // --------------------------------------------------

  async function handleSaveGoals() {

    if (savingGoals) return;

    // Calories up to 20000, protein up to 1000 g. Blank = no goal.
    const calories = parseGoal(goalCaloriesText, 20000);
    const protein = parseGoal(goalProteinText, 1000);

    if (!calories.ok || !protein.ok) {
      showAlert(
        'Check the numbers',
        'Goals must be whole numbers above 0. Leave a box empty for no goal.'
      );
      return;
    }

    setSavingGoals(true);

    try {
      const saved = await saveGoals(calories.value, protein.value);

      if (!saved) {
        showAlert(
          'Could not save goals',
          'Your goals were not saved. Check the user_goals table exists in Supabase and that you are online.'
        );
        return;
      }

      // Share the new goals with the Today and Summary tabs
      setGoals({
        calorie_goal: calories.value,
        protein_goal_g: protein.value,
      });

      showAlert('Goals saved', 'The Today and Summary tabs now use them.');

    } finally {
      setSavingGoals(false);
    }
  }


  // --------------------------------------------------
  // LOG OUT
  // --------------------------------------------------

  function handleLogout() {

    showAlert(
      'Log out?',
      'You will need your email and password to log back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {

            const loggedOut = await logoutUser();

            // When it works, the login listener in _layout.tsx sees the
            // change and shows the login screen by itself.
            if (!loggedOut) {
              showAlert('Could not log out', 'Please try again.');
            }
          },
        },
      ]
    );
  }


  return (
    <Screen>

      <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 20 }}>
        Settings
      </Text>

      {/* ---------- ABOUT YOU ---------- */}
      <View
        style={{
          padding: 12,
          borderWidth: 1,
          borderColor: '#888888',
          borderRadius: 10,
          marginBottom: 20,
        }}
      >
        <Text style={{ fontWeight: 'bold' }}>About you</Text>
        <Text style={{ fontSize: 12, marginTop: 2 }}>
          Used to estimate how many calories you need each day. For adults only.
        </Text>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13 }}>Weight (kg)</Text>
            <TextInput
              value={weightText}
              onChangeText={setWeightText}
              keyboardType="decimal-pad"
              placeholder="e.g. 75"
              placeholderTextColor="#AAAAAA"
              style={inputStyle}
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13 }}>Age</Text>
            <TextInput
              value={ageText}
              onChangeText={setAgeText}
              keyboardType="number-pad"
              placeholder="e.g. 30"
              placeholderTextColor="#AAAAAA"
              style={inputStyle}
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13 }}>Height (cm)</Text>
            <TextInput
              value={heightText}
              onChangeText={setHeightText}
              keyboardType="decimal-pad"
              placeholder="e.g. 175"
              placeholderTextColor="#AAAAAA"
              style={inputStyle}
            />
          </View>

        </View>

        <Text style={{ fontSize: 13, marginTop: 12 }}>
          Sex (used in the calorie formula)
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          {(['male', 'female'] as Sex[]).map((option) => {
            const selected = sex === option;
            return (
              <Pressable
                key={option}
                onPress={() => setSex(option)}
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
                <Text style={{ fontWeight: selected ? 'bold' : 'normal' }}>
                  {option === 'male' ? 'Male' : 'Female'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={{ fontSize: 13, marginTop: 12 }}>
          Usual activity: {activityLevel} / {MAX_ACTIVITY_LEVEL}
        </Text>
        <View style={{ marginTop: 4 }}>
          <ActivitySlider
            value={activityLevel}
            onChange={setActivityLevel}
            max={MAX_ACTIVITY_LEVEL}
          />
        </View>
        <Text style={{ marginTop: 6 }}>
          {activityLevel}: {ACTIVITY_LEVELS[activityLevel].description}
        </Text>
        <Text style={{ fontSize: 12, marginTop: 2 }}>
          Slide, tap the bar or use - and +. Think of a typical week.
        </Text>

        <View style={{ alignItems: 'flex-end', marginTop: 8 }}>
          <Button
            title={savingProfile ? 'Saving...' : 'Save details'}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          />
        </View>

        {/* The estimate (updates as you change the boxes or the slider) */}
        <View
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: '#88888855',
          }}
        >
          {estimate ? (
            <>
              <Text style={{ fontWeight: 'bold' }}>
                Estimated: about {estimate.total} kcal a day
              </Text>
              <Text style={{ fontSize: 12, marginTop: 2 }}>
                This is roughly what keeps your weight steady: about {estimate.bmr} kcal
                for your resting body, times {activityMultiplier(activityLevel).toFixed(2)} for
                your activity level. It is a rough estimate, not medical advice.
              </Text>
              <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
                <Button
                  title="Use as my calorie goal"
                  onPress={handleUseEstimate}
                  disabled={savingGoals}
                />
              </View>
            </>
          ) : (
            <Text style={{ fontSize: 12 }}>
              Fill in weight, age (18-100), height and sex to see an estimate.
            </Text>
          )}
        </View>
      </View>

      {/* ---------- DAILY GOALS ---------- */}
      <View
        style={{
          padding: 12,
          borderWidth: 1,
          borderColor: '#888888',
          borderRadius: 10,
          marginBottom: 20,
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
              style={inputStyle}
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
              style={inputStyle}
            />
          </View>

        </View>

        <View style={{ alignItems: 'flex-end', marginTop: 8 }}>
          <Button
            title={savingGoals ? 'Saving...' : 'Save goals'}
            onPress={handleSaveGoals}
            disabled={savingGoals}
          />
        </View>
      </View>

      {/* ---------- ACCOUNT ---------- */}
      <View
        style={{
          padding: 12,
          borderWidth: 1,
          borderColor: '#888888',
          borderRadius: 10,
        }}
      >
        <Text style={{ fontWeight: 'bold' }}>Account</Text>
        <Text style={{ marginTop: 4 }}>
          {email ? `Logged in as ${email}` : 'Logged in'}
        </Text>

        <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
          <Button title="Log out" color="#d32f2f" onPress={handleLogout} />
        </View>
      </View>

    </Screen>
  );
}
