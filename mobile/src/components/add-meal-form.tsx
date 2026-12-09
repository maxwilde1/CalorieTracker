// The "Add a meal" form on the Today tab, for food that was NOT photographed
// by the ESP32. The person can give any mix of:
//   a photo (taken or chosen on the phone), a title, a description,
//   calories and protein.
// Anything left empty is estimated by OpenAI (via the add-meal function).
// If calories AND protein are typed in, the meal is logged straight away.

import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Button, Image, Platform, TextInput, View } from 'react-native';

import { Text, useThemeColors } from '@/components/app-text';
import { DateTimeField } from '@/components/date-time-field';
import { showAlert } from '@/lib/show-alert';
import { addMeal } from '@/lib/supabase';

type Props = {
  defaultEatenAt: Date;                       // the time the meal starts with
  onSaved: (eatenAt: Date) => void;           // called after the meal is saved
  onCancel: () => void;
};

// Turns the text in a number box into a number.
// Blank = null ("please estimate"). Returns 'bad' for something invalid.
function readNumber(text: string, max: number): number | null | 'bad' {
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '') return null;
  const number = Number(cleaned);
  if (!Number.isFinite(number) || number < 0 || number > max) return 'bad';
  return number;
}

export function AddMealForm({ defaultEatenAt, onSaved, onCancel }: Props) {

  const colors = useThemeColors();

  // The photo: where it is (to show a preview) and its base64 text (to send)
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);

  // The text boxes always hold TEXT
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [caloriesText, setCaloriesText] = useState('');
  const [proteinText, setProteinText] = useState('');
  const [eatenAt, setEatenAt] = useState(defaultEatenAt);
  const [saving, setSaving] = useState(false);

  const inputStyle = {
    borderWidth: 1,
    borderColor: '#888888',
    borderRadius: 6,
    padding: 8,
    marginTop: 4,
    color: colors.text,
  };

  // --------------------------------------------------
  // CHOOSE OR TAKE A PHOTO
  // --------------------------------------------------

  async function pickPhoto(useCamera: boolean) {

    // The camera needs permission first (the photo library picker does not)
    if (useCamera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        showAlert('Camera not allowed', 'Allow camera access in your phone settings to take a photo.');
        return;
      }
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.5,       // smaller file, faster upload
      base64: true,       // we need the photo as text to send it
    };

    const result = useCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);

    // The person pressed cancel
    if (result.canceled) return;

    const asset = result.assets[0];

    if (!asset.base64) {
      showAlert('Could not read the photo', 'Please try another photo.');
      return;
    }

    setPhoto({ uri: asset.uri, base64: asset.base64 });
  }

  // --------------------------------------------------
  // LOG THE MEAL
  // --------------------------------------------------

  async function handleSave() {

    if (saving) return;

    const calories = readNumber(caloriesText, 10000);
    const protein = readNumber(proteinText, 1000);

    if (calories === 'bad' || protein === 'bad') {
      showAlert(
        'Check the numbers',
        'Calories must be 0 to 10000 and protein 0 to 1000. Leave a box empty to have it estimated.'
      );
      return;
    }

    if (!photo && !title.trim() && !description.trim()) {
      showAlert('Add something', 'Add a photo, a title or a description.');
      return;
    }

    setSaving(true);

    try {
      const result = await addMeal({
        title: title.trim(),
        description: description.trim(),
        calories,
        protein_g: protein,
        image_base64: photo ? photo.base64 : null,
        eaten_at: eatenAt.toISOString(),
      });

      if (!result.ok) {
        showAlert('Could not add the meal', result.message);
        return;
      }

      const meal = result.meal;
      const kcal = `${Math.round(Number(meal.calories))} kcal${result.calories_estimated ? ' (estimated)' : ''}`;
      const prot = `${Math.round(Number(meal.protein_g))} g protein${result.protein_estimated ? ' (estimated)' : ''}`;

      showAlert('Meal added', `${meal.food_name}: ${kcal}, ${prot}`);

      onSaved(new Date(meal.eaten_at));

    } finally {
      setSaving(false);
    }
  }

  const canSave = !!photo || title.trim() !== '' || description.trim() !== '';
  const willEstimate = caloriesText.trim() === '' || proteinText.trim() === '';

  return (
    <View
      style={{
        padding: 12,
        borderWidth: 1,
        borderColor: '#888888',
        borderRadius: 12,
        marginBottom: 20,
      }}
    >

      <Text style={{ fontWeight: 'bold' }}>Add a meal</Text>
      <Text style={{ fontSize: 12, marginTop: 2 }}>
        Add a photo, a title, a description, or any mix. Leave calories or
        protein empty and they are estimated for you.
      </Text>

      {/* ---------- PHOTO ---------- */}
      {photo && (
        <View style={{ marginTop: 8, alignItems: 'flex-start' }}>
          <Image
            source={{ uri: photo.uri }}
            style={{ width: 160, height: 160, borderRadius: 8 }}
            resizeMode="cover"
          />
        </View>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {/* On a phone there are two buttons. In a browser there is one:
            on an iPhone, Safari offers "Take Photo" in that same menu. */}
        {Platform.OS !== 'web' && (
          <Button title="Take photo" onPress={() => pickPhoto(true)} disabled={saving} />
        )}
        <Button
          title={Platform.OS === 'web' ? (photo ? 'Change photo' : 'Add photo') : 'Choose photo'}
          onPress={() => pickPhoto(false)}
          disabled={saving}
        />
        {photo && (
          <Button title="Remove photo" color="#d32f2f" onPress={() => setPhoto(null)} disabled={saving} />
        )}
      </View>

      {/* ---------- TITLE AND DESCRIPTION ---------- */}
      <Text style={{ fontSize: 13, marginTop: 12 }}>Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Chicken wrap"
        placeholderTextColor="#AAAAAA"
        maxLength={100}
        style={inputStyle}
      />

      <Text style={{ fontSize: 13, marginTop: 8 }}>Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="e.g. Large tortilla, grilled chicken, salad, mayo"
        placeholderTextColor="#AAAAAA"
        multiline
        maxLength={1000}
        style={[inputStyle, { minHeight: 60, textAlignVertical: 'top' }]}
      />

      {/* ---------- CALORIES AND PROTEIN ---------- */}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13 }}>Calories (kcal)</Text>
          <TextInput
            value={caloriesText}
            onChangeText={setCaloriesText}
            keyboardType="decimal-pad"
            placeholder="Estimate for me"
            placeholderTextColor="#AAAAAA"
            style={inputStyle}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13 }}>Protein (g)</Text>
          <TextInput
            value={proteinText}
            onChangeText={setProteinText}
            keyboardType="decimal-pad"
            placeholder="Estimate for me"
            placeholderTextColor="#AAAAAA"
            style={inputStyle}
          />
        </View>
      </View>

      {/* ---------- WHEN ---------- */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: 10,
        }}
      >
        <Text style={{ fontSize: 13 }}>When eaten</Text>
        <DateTimeField value={eatenAt} onChange={setEatenAt} maxDate={new Date()} />
      </View>

      {/* ---------- BUTTONS ---------- */}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        <Button title="Cancel" onPress={onCancel} disabled={saving} />
        <Button
          title={saving ? (willEstimate ? 'Estimating...' : 'Saving...') : 'Log meal'}
          onPress={handleSave}
          disabled={saving || !canSave}
        />
      </View>

    </View>
  );
}
