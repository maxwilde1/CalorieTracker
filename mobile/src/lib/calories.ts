// Calorie estimate and activity levels.
//
// Two ideas live in this file:
//   1. A daily calorie ESTIMATE from weight, height, age, sex and a
//      0-10 "usual activity" level (set in Settings).
//   2. A small calorie ADJUSTMENT for one day, chosen on the Today tab
//      (nothing / light / average / higher / heavy).
// All the numbers are here, in one place, so they are easy to change.
// They are estimates, not medical advice.

// --------------------------------------------------
// THE PERSON'S DETAILS
// --------------------------------------------------

export type Sex = 'male' | 'female';

// null means "not filled in yet"
export type Profile = {
  weight_kg: number | null;
  age: number | null;
  height_cm: number | null;
  sex: Sex | null;
  activity_level: number | null; // 0 to 10
};

export const EMPTY_PROFILE: Profile = {
  weight_kg: null,
  age: null,
  height_cm: null,
  sex: null,
  activity_level: null,
};

// What the Settings form accepts (the estimate is for adults)
export const LIMITS = {
  weight_kg: { min: 30, max: 300 },
  age: { min: 18, max: 100 },
  height_cm: { min: 120, max: 230 },
};


// --------------------------------------------------
// USUAL ACTIVITY: THE 0-10 SLIDER
// --------------------------------------------------

// Each level has a description (shown under the slider) and a
// "multiplier": how many times more calories you burn than your resting
// body does. It goes from 1.2 (hardly moving) up to 1.9 (very active),
// which are the usual figures used with this kind of formula.
export const ACTIVITY_LEVELS: { description: string }[] = [
  { description: 'Resting most of the day, very little movement' },            // 0
  { description: 'No movement: sitting or lying down all day, no exercise' },   // 1
  { description: 'Mostly seated, a short walk now and then' },                  // 2
  { description: 'Light walking most days, mostly seated work' },               // 3
  { description: 'On your feet for part of the day (e.g. hospitality, retail)' }, // 4
  { description: 'On your feet most of the day, or 1 exercise session a week' }, // 5
  { description: '2-3 exercise sessions a week' },                              // 6
  { description: '4 exercise sessions a week' },                                // 7
  { description: '5-6 exercise sessions a week' },                              // 8
  { description: 'Exercise every day' },                                        // 9
  { description: 'Exercise every day plus a very physical job (or twice a day)' }, // 10
];

export const MAX_ACTIVITY_LEVEL = ACTIVITY_LEVELS.length - 1; // 10

// Level 0 = 1.20, level 10 = 1.90, in equal steps of 0.07
export function activityMultiplier(level: number) {
  return 1.2 + 0.07 * level;
}


// --------------------------------------------------
// THE ESTIMATE
// --------------------------------------------------

// True when every box is filled in and inside the sensible limits
export function isProfileComplete(p: Profile) {
  return (
    p.weight_kg !== null && p.weight_kg >= LIMITS.weight_kg.min && p.weight_kg <= LIMITS.weight_kg.max &&
    p.age !== null && p.age >= LIMITS.age.min && p.age <= LIMITS.age.max &&
    p.height_cm !== null && p.height_cm >= LIMITS.height_cm.min && p.height_cm <= LIMITS.height_cm.max &&
    p.sex !== null &&
    p.activity_level !== null && p.activity_level >= 0 && p.activity_level <= MAX_ACTIVITY_LEVEL
  );
}

// Returns null until the details are complete.
//
// bmr   = "basal metabolic rate": calories your body burns just staying
//         alive. This uses the Mifflin-St Jeor formula:
//           10 x weight(kg) + 6.25 x height(cm) - 5 x age + 5 (men)
//           10 x weight(kg) + 6.25 x height(cm) - 5 x age - 161 (women)
// total = bmr x the activity multiplier = calories to stay at the same weight
export function estimateDailyCalories(p: Profile) {

  if (!isProfileComplete(p)) return null;

  const bmr =
    10 * p.weight_kg! +
    6.25 * p.height_cm! -
    5 * p.age! +
    (p.sex === 'male' ? 5 : -161);

  const total = bmr * activityMultiplier(p.activity_level!);

  return {
    bmr: Math.round(bmr),
    total: Math.round(total),
  };
}


// --------------------------------------------------
// ONE DAY'S ACTIVITY: THE TODAY TAB PICKER
// --------------------------------------------------

// "Average" means a normal day for THIS person, i.e. what they chose in
// Settings. The other choices add or remove calories compared with that.
//
// The "adjustment" numbers below are only a FALLBACK, used until the
// person has filled in "About you" in Settings. Once they have, the amounts
// are worked out from their own details by dayAdjustments() further down.
export const DAY_ACTIVITY = [
  { name: 'Nothing', adjustment: -300, description: 'Barely moved: sat or rested most of the day' },
  { name: 'Light',   adjustment: -150, description: 'Less movement than a normal day for you' },
  { name: 'Average', adjustment: 0,    description: 'A normal day for you, as set in Settings' },
  { name: 'Higher',  adjustment: 250,  description: 'More movement or exercise than a normal day' },
  { name: 'Heavy',   adjustment: 500,  description: 'A lot more than usual: a very active or long workout day' },
];

export const DEFAULT_DAY_ACTIVITY = 2; // "Average"

// "+250 kcal", "-150 kcal" or "no change"
export function adjustmentText(adjustment: number) {
  if (adjustment === 0) return 'no change';
  return `${adjustment > 0 ? '+' : ''}${adjustment} kcal`;
}


// The real adjustments for the five choices, worked out for this person.
//
// Idea: a day is a different activity level, so it burns a different number
// of calories. The difference between a day and the person's usual day is
//   (day multiplier - usual multiplier) x their resting calories (BMR)
// - "Nothing" uses the level 1 multiplier ("no movement"), but never goes
//   above the person's usual level.
// - "Light" is halfway between Nothing and usual.
// - "Higher" and "Heavy" are 2 and 4 slider steps above usual (+0.14, +0.28).
// So someone with a high usual level loses MORE calories on a "Nothing"
// day than someone with a low usual level, which is what you would expect.
//
// Returns the five amounts (rounded to the nearest 10 kcal) and whether
// they are personal (true) or the fixed fallback numbers (false).
export function dayAdjustments(profile: Profile) {

  const estimate = estimateDailyCalories(profile);

  if (!estimate) {
    return { amounts: DAY_ACTIVITY.map((option) => option.adjustment), personal: false };
  }

  const usual = activityMultiplier(profile.activity_level!);
  const nothing = Math.min(activityMultiplier(1), usual);
  const step = activityMultiplier(1) - activityMultiplier(0); // 0.07

  const multipliers = [
    nothing,
    (nothing + usual) / 2,
    usual,
    usual + 2 * step,
    usual + 4 * step,
  ];

  const amounts = multipliers.map(
    (multiplier) => Math.round(((multiplier - usual) * estimate.bmr) / 10) * 10 || 0
  );

  return { amounts, personal: true };
}
