// Shapes of the data used by several screens.
// (A "type" describes what an object looks like; it does not run any code.)

// Describes each photo returned by Supabase
export type Photo = {
  name: string;
  url: string;
};

// Describes the nutrition results returned by OpenAI
export type PhotoAnalysis = {
  food_name: string;
  calories: number;
  protein_g: number;
  notes: string;
};

// Describes a saved meal in our food diary
export type SavedMeal = {
  id: string;
  food_name: string;
  calories: number;
  protein_g: number;
  eaten_at: string;
};
