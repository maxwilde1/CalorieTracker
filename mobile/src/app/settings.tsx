// SETTINGS TAB: the daily goals and logging out.
// (The goals form used to be hidden behind a "Goals" button on the home screen.)

import { useEffect, useState } from 'react';
import { Alert, Button, TextInput, View } from 'react-native';

import { Text, useThemeColors } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { useGoals } from '@/lib/goals-context';
import { parseGoal } from '@/lib/helpers';
import { logoutUser, saveGoals, supabase } from '@/lib/supabase';

export default function SettingsScreen() {

  const colors = useThemeColors();

  // The goals shared with the other tabs
  const { goals, setGoals } = useGoals();

  // The text boxes always hold TEXT, so the goals are strings here
  const [goalCaloriesText, setGoalCaloriesText] = useState('');
  const [goalProteinText, setGoalProteinText] = useState('');
  const [savingGoals, setSavingGoals] = useState(false);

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

  // Look up who is logged in, once
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
    });
  }, []);


  // --------------------------------------------------
  // SAVE THE GOALS
  // --------------------------------------------------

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

      // Share the new goals with the Today and Summary tabs
      setGoals({
        calorie_goal: calories.value,
        protein_goal_g: protein.value,
      });

      Alert.alert('Goals saved', 'The Today and Summary tabs now use them.');

    } finally {
      setSavingGoals(false);
    }
  }


  // --------------------------------------------------
  // LOG OUT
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

            // When it works, the login listener in _layout.tsx sees the
            // change and shows the login screen by itself.
            if (!loggedOut) {
              Alert.alert('Could not log out', 'Please try again.');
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
