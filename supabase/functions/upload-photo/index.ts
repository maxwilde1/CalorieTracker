// upload-photo
//
// Receives a photo from the ESP32-CAM, saves it in Supabase Storage and
// (NEW) analyses it automatically with OpenAI, saving the meal in the
// `meals` table so it is already in the app when you open it.
//
// Secrets this function needs (Supabase > Edge Functions > Secrets):
//   DEVICE_UPLOAD_TOKEN     the password the ESP32 sends (already set)
//   OPENAI_API_KEY          your OpenAI key (already set)
//   DEVICE_OWNER_USER_ID    NEW: the id of the user these photos belong to
//   AUTO_ANALYSE            OPTIONAL: set to "off" to stop automatic analysis

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// Supabase provides "EdgeRuntime", which lets work carry on AFTER the
// reply has been sent. This line only tells TypeScript that it exists.
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

// What we ask OpenAI to send back
type FoodAnalysis = {
  is_food: boolean;
  food_name: string;
  calories: number;
  protein_g: number;
  notes: string;
};


// --------------------------------------------------
// ASK OPENAI ABOUT THE PHOTO
// --------------------------------------------------

// Sends the photo to OpenAI. Returns the checked result, or null if
// anything went wrong (so the caller can simply skip the photo).
async function askOpenAI(
  bytes: Uint8Array,
  apiKey: string,
): Promise<FoodAnalysis | null> {

  // Convert the binary photo into base64 text, which can be sent in JSON.
  // This is done in small chunks to avoid running out of memory.
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  const base64 = btoa(binary);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You estimate food nutrition from photographs. " +
            "First decide whether the photo shows food or a drink that " +
            "a person is about to eat or drink. " +
            "If the photo does NOT show food (for example a wall, a table, " +
            "a person, an empty plate or a blurry photo) return JSON with " +
            "is_food false, food_name 'Not food', calories 0, protein_g 0, " +
            "items as an empty array, and say what you can see in notes. " +
            "If it is food, base the estimate on what is actually visible in " +
            "THIS photo, not on typical portions. " +
            "Identify each separate food or drink item. For each one, judge " +
            "how much of the plate or container it covers and estimate its " +
            "weight in grams. " +
            "Use visible cues for scale: a standard dinner plate is about " +
            "26 to 27 cm across, and also use cutlery, glasses, cups and hands. " +
            "Return JSON containing is_food (boolean), items (an array with " +
            "one entry per item, each with name (string), grams (number), " +
            "calories (number) and protein_g (number)), food_name (a short " +
            "name for the whole meal), calories (number, the total of the " +
            "items), protein_g (number, the total of the items) and notes " +
            "(string). " +
            "Write ONE short sentence in notes giving your main assumption, " +
            "for example: Assumed a 26 cm dinner plate. " +
            "Do not add general disclaimers or hedging.",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Is this food? If so, estimate calories and protein.",
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${base64}`,
                detail: "high",
              },
            },
          ],
        },
      ],
    }),
  });

  // Log problems WITHOUT printing any secrets
  if (!response.ok) {
    console.error("OpenAI request failed:", response.status);
    return null;
  }

  // Read the JSON the AI wrote
  let parsed;
  try {
    const data = await response.json();
    parsed = JSON.parse(data.choices[0].message.content);
  } catch {
    console.error("Could not read the AI result");
    return null;
  }

  // Never trust the AI's answer blindly: check every field
  if (typeof parsed?.is_food !== "boolean") return null;

  const notes = typeof parsed.notes === "string" ? parsed.notes : "";

  // Not food: no need to look at the numbers
  if (!parsed.is_food) {
    return { is_food: false, food_name: "Not food", calories: 0, protein_g: 0, notes };
  }

  const calories = Number(parsed.calories);
  const protein = Number(parsed.protein_g);

  if (
    typeof parsed.food_name !== "string" ||
    parsed.food_name.trim() === "" ||
    !Number.isFinite(calories) || calories < 0 || calories > 10000 ||
    !Number.isFinite(protein) || protein < 0 || protein > 1000
  ) {
    console.error("The AI result failed the checks");
    return null;
  }

  return {
    is_food: true,
    food_name: parsed.food_name.trim(),
    calories,
    protein_g: protein,
    notes,
  };
}


// --------------------------------------------------
// ANALYSE THE PHOTO AND SAVE THE MEAL
// --------------------------------------------------

// Runs in the background after the ESP32 has been answered.
// It never throws: if something fails it logs the problem and stops.
async function analyseAndSaveMeal(
  supabase: SupabaseClient,
  ownerId: string,
  filename: string,
  bytes: Uint8Array,
) {
  try {

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      console.error("Auto-analysis skipped: OPENAI_API_KEY is not set");
      return;
    }

    // Never pay for the same photo twice: stop if a meal already exists.
    // If this check itself fails we also stop, rather than risk a repeat.
    const { data: existing, error: existingError } = await supabase
      .from("meals")
      .select("id")
      .eq("user_id", ownerId)
      .eq("photo_filename", filename)
      .maybeSingle();

    if (existingError) {
      console.error("Auto-analysis skipped (check failed):", existingError.message);
      return;
    }
    if (existing) {
      console.log("Auto-analysis skipped: meal already exists for", filename);
      return;
    }

    // Ask the AI
    const analysis = await askOpenAI(bytes, apiKey);
    if (!analysis) return;

    // A photo of a wall, a table and so on: keep the photo, save no meal
    if (!analysis.is_food) {
      console.log("Not food, no meal saved:", filename);
      return;
    }

    // Save the meal. eaten_at is left out, so the database fills in the
    // current time (roughly when the photo was taken).
    // ignoreDuplicates means an existing row is never overwritten.
    const { error } = await supabase
      .from("meals")
      .upsert(
        {
          user_id: ownerId,
          photo_filename: filename,
          food_name: analysis.food_name,
          calories: analysis.calories,
          protein_g: analysis.protein_g,
          notes: analysis.notes,
        },
        { onConflict: "user_id,photo_filename", ignoreDuplicates: true },
      );

    if (error) {
      console.error("Saving the meal failed:", error.message);
      return;
    }

    console.log("Meal saved automatically:", filename);

  } catch (err) {
    console.error("Auto-analysis failed:", err);
  }
}


// --------------------------------------------------
// THE FUNCTION THE ESP32 CALLS
// --------------------------------------------------

Deno.serve(async (req) => {

  // 1. Check the device token
  const providedToken = req.headers.get("x-device-token");
  const correctToken = Deno.env.get("DEVICE_UPLOAD_TOKEN");

  if (!correctToken || providedToken !== correctToken) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 2. Work out whose photo this is (NEW).
  // Photos are saved in a folder named after the owner's user id, which is
  // where the mobile app and analyse-photo look for them.
  const ownerId = Deno.env.get("DEVICE_OWNER_USER_ID");

  // The id must look like a real UUID, because it becomes part of the file path
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!ownerId || !uuidPattern.test(ownerId)) {
    console.error("DEVICE_OWNER_USER_ID is missing or not a valid user id");
    return new Response("Device owner not configured", { status: 500 });
  }

  // 3. Read the photo
  const photo = await req.arrayBuffer();

  if (photo.byteLength === 0) {
    return new Response("No photo received", { status: 400 });
  }

  // Check the JPEG file signature
  const bytes = new Uint8Array(photo);

  if (
    bytes.length < 4 ||
    bytes[0] !== 0xFF ||
    bytes[1] !== 0xD8 ||
    bytes[2] !== 0xFF
  ) {
    return new Response("Invalid JPEG image", { status: 400 });
  }

  // 4. Connect to Supabase with the service role key.
  // This key bypasses Row Level Security, so it must never leave the server.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 5. Generate a unique filename and put it in the owner's folder
  const filename = `${crypto.randomUUID()}.jpg`;
  const path = `${ownerId}/${filename}`;

  // 6. Save the photo
  const { error } = await supabase.storage
    .from("food-photos")
    .upload(path, photo, {
      contentType: "image/jpeg",
    });

  if (error) {
    return new Response(error.message, { status: 500 });
  }

  // 7. Analyse the photo in the BACKGROUND (NEW).
  // waitUntil lets the analysis carry on after we reply, so the ESP32 is
  // not kept waiting for OpenAI. Set the secret AUTO_ANALYSE to "off" to
  // switch this off without changing any code.
  if (Deno.env.get("AUTO_ANALYSE") !== "off") {
    EdgeRuntime.waitUntil(
      analyseAndSaveMeal(supabase, ownerId, filename, bytes),
    );
  }

  // 8. Reply to the ESP32 straight away, in the same format as before
  return Response.json({
    message: "Photo saved successfully!",
    filename: filename,
  });
});
