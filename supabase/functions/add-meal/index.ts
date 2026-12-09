// add-meal
//
// Logs a meal that did NOT come from the ESP32. The app sends any mix of:
//   - title        (e.g. "Chicken wrap")
//   - description  (e.g. "Large tortilla, grilled chicken, salad, mayo")
//   - photo        (a JPEG taken or chosen on the phone, as base64 text)
//   - calories     (if the person already knows them)
//   - protein_g    (same)
//   - eaten_at     (when it was eaten; defaults to now)
//
// What it does:
//   * If BOTH calories and protein are given, it logs the meal straight in.
//     OpenAI is not used.
//   * Otherwise it asks OpenAI to estimate whatever is missing, using the
//     title, description and photo. Numbers the person typed are never changed.
//   * If there is a photo, it is saved in the person's photo folder, so it
//     also shows in the Photos tab.
//
// Secrets this function uses (all already set for the other functions):
//   OPENAI_API_KEY, plus the SUPABASE_* ones Supabase provides automatically.

import { createClient } from "npm:@supabase/supabase-js@2";

type Estimate = {
  is_food: boolean;
  food_name: string;
  calories: number;
  protein_g: number;
  notes: string;
};

// A small helper so every error has the same shape: { error: "..." }
function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}


// --------------------------------------------------
// ASK OPENAI
// --------------------------------------------------

// Returns the checked estimate, or null if anything went wrong.
// "known" holds numbers the person typed: those are exact.
async function askOpenAI(
  apiKey: string,
  title: string,
  description: string,
  known: { calories: number | null; protein_g: number | null },
  imageBase64: string | null,
): Promise<Estimate | null> {

  // The text part: everything the person told us
  const lines: string[] = [];
  if (title) lines.push(`Title: ${title}`);
  if (description) lines.push(`Description: ${description}`);
  if (known.calories !== null) lines.push(`Known calories (exact): ${known.calories}`);
  if (known.protein_g !== null) lines.push(`Known protein in grams (exact): ${known.protein_g}`);
  if (lines.length === 0) lines.push("Only a photo was given.");

  const content: unknown[] = [
    { type: "text", text: lines.join("\n") },
  ];

  if (imageBase64) {
    content.push({
      type: "image_url",
      image_url: {
        url: `data:image/jpeg;base64,${imageBase64}`,
        detail: "high",
      },
    });
  }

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
            "You estimate food nutrition. The person describes a meal with a " +
            "title and/or description, and sometimes a photo. Base the " +
            "estimate on what they wrote and on what is visible in the photo. " +
            "Use any quantities they mention (for example 2 slices or 300 g). " +
            "If no quantity is given, assume one normal serving. " +
            "If there is a photo, use visible cues for scale: a standard " +
            "dinner plate is about 26 to 27 cm across, and also use cutlery, " +
            "cups and hands. " +
            "Identify each separate food or drink item, estimate its weight " +
            "in grams, then add up the totals. " +
            "Values marked exact were typed by the person: use them as the " +
            "totals and only estimate what is missing. " +
            "Return JSON containing is_food (boolean), items (an array with " +
            "one entry per item, each with name (string), grams (number), " +
            "calories (number) and protein_g (number)), food_name (a short " +
            "name for the whole meal), calories (number, the total), " +
            "protein_g (number, the total) and notes (string). " +
            "Write ONE short sentence in notes giving your main assumption, " +
            "for example: Assumed one normal serving. " +
            "Do not add general disclaimers or hedging. " +
            "If ONLY a photo was given and it does not show food or a drink, " +
            "set is_food to false, food_name to 'Not food', calories 0, " +
            "protein_g 0, items to an empty array and say what you can see " +
            "in notes. If any text was given, set is_food to true.",
        },
        { role: "user", content },
      ],
    }),
  });

  // Log problems WITHOUT printing any secrets
  if (!response.ok) {
    console.error("OpenAI request failed:", response.status);
    return null;
  }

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
// THE FUNCTION THE APP CALLS
// --------------------------------------------------

// CORS: when the app runs as a WEBSITE, the browser first asks the function
// "may a page on another address call you?" (an OPTIONS request) and only
// continues if the answer carries these headers. Phones do not need this,
// but the website does, otherwise every call fails in the browser.
// Access is still protected by the login token, not by the address.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

async function handler(req: Request): Promise<Response> {

  if (req.method !== "POST") {
    return fail("Method not allowed", 405);
  }

  // 1. Who is calling? (the same login check as analyse-photo)
  const authHeader = req.headers.get("Authorization");

  if (!authHeader?.startsWith("Bearer ")) {
    return fail("Not logged in", 401);
  }

  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: { user }, error: authError } =
    await userClient.auth.getUser(authHeader.slice(7));

  if (authError || !user) {
    return fail("Invalid login", 401);
  }

  // 2. Read and check what the app sent
  let body;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";

  if (title.length > 100) return fail("The title is too long (100 characters at most).", 400);
  if (description.length > 1000) return fail("The description is too long (1000 characters at most).", 400);

  // Numbers: missing / null means "please estimate"
  function readNumber(value: unknown, max: number, label: string): number | null | "bad" {
    if (value === undefined || value === null || value === "") return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > max) return "bad";
    return number;
  }

  const caloriesGiven = readNumber(body?.calories, 10000, "calories");
  const proteinGiven = readNumber(body?.protein_g, 1000, "protein");

  if (caloriesGiven === "bad") return fail("Calories must be a number from 0 to 10000.", 400);
  if (proteinGiven === "bad") return fail("Protein must be a number from 0 to 1000.", 400);

  // The photo (optional): base64 text of a JPEG
  let imageBase64: string | null = null;
  let imageBytes: Uint8Array | null = null;

  if (typeof body?.image_base64 === "string" && body.image_base64 !== "") {
    // Remove a "data:image/jpeg;base64," prefix if the app left one on
    imageBase64 = body.image_base64.replace(/^data:image\/[a-z]+;base64,/i, "");

    if (imageBase64.length > 8 * 1024 * 1024) {
      return fail("The photo is too large. Try a smaller one.", 413);
    }

    try {
      imageBytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));
    } catch {
      return fail("The photo could not be read.", 400);
    }

    // Check the JPEG file signature
    if (
      imageBytes.length < 4 ||
      imageBytes[0] !== 0xFF || imageBytes[1] !== 0xD8 || imageBytes[2] !== 0xFF
    ) {
      return fail("Please use a JPEG photo.", 400);
    }
  }

  // Something to go on is needed
  if (!title && !description && !imageBase64) {
    return fail("Add a photo, a title or a description.", 400);
  }

  // When it was eaten (optional). Not in the future, and valid.
  let eatenAt: string | null = null;
  if (typeof body?.eaten_at === "string") {
    const date = new Date(body.eaten_at);
    if (!Number.isNaN(date.getTime()) && date.getTime() <= Date.now() + 60 * 1000) {
      eatenAt = date.toISOString();
    }
  }

  // 3. Work out the numbers
  let foodName = title;
  let calories = caloriesGiven as number | null;
  let protein = proteinGiven as number | null;
  let aiNote = "";
  let caloriesEstimated = false;
  let proteinEstimated = false;

  const needsAI = calories === null || protein === null;

  if (needsAI) {
    const apiKey = Deno.env.get("OPENAI_API_KEY");

    if (!apiKey) {
      return fail("OpenAI is not set up on the server.", 500);
    }

    const estimate = await askOpenAI(
      apiKey,
      title,
      description,
      { calories, protein_g: protein },
      imageBase64,
    );

    if (!estimate) {
      // Calories typed in? Then log the meal anyway; only protein is missing.
      if (calories !== null) {
        protein = 0;
        aiNote = "Protein could not be estimated.";
      } else {
        return fail("The AI could not estimate this meal. Try again, or type in the calories.", 502);
      }
    } else if (!estimate.is_food) {
      return fail("That photo does not look like food. Add a title or description if it is.", 422);
    } else {
      if (calories === null) { calories = estimate.calories; caloriesEstimated = true; }
      if (protein === null) { protein = estimate.protein_g; proteinEstimated = true; }
      if (!foodName) foodName = estimate.food_name;
      aiNote = estimate.notes;
    }
  }

  if (!foodName) foodName = "Meal";

  // 4. Save the photo (if there is one) in the person's photo folder.
  // The service role key is only used AFTER the login check above, and the
  // folder is always the verified user's own id.
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let photoFilename: string | null = null;

  if (imageBytes) {
    const filename = `${crypto.randomUUID()}.jpg`;

    const { error: uploadError } = await admin.storage
      .from("food-photos")
      .upload(`${user.id}/${filename}`, imageBytes, { contentType: "image/jpeg" });

    if (uploadError) {
      console.error("Photo upload failed:", uploadError.message);
      return fail("The photo could not be saved. Please try again.", 500);
    }

    photoFilename = filename;
  }

  // 5. Save the meal
  const notes = [description, aiNote].filter((part) => part !== "").join("\n");

  const { data: meal, error: insertError } = await admin
    .from("meals")
    .insert({
      user_id: user.id,
      photo_filename: photoFilename,
      food_name: foodName,
      calories,
      protein_g: protein,
      notes,
      ...(eatenAt && { eaten_at: eatenAt }),
    })
    .select("id, food_name, calories, protein_g, eaten_at")
    .single();

  if (insertError || !meal) {
    console.error("Saving the meal failed:", insertError?.message);

    // Do not leave an orphan photo behind
    if (photoFilename) {
      await admin.storage.from("food-photos").remove([`${user.id}/${photoFilename}`]);
    }

    return fail("The meal could not be saved. Please try again.", 500);
  }

  return Response.json({
    meal,
    calories_estimated: caloriesEstimated,
    protein_estimated: proteinEstimated,
    note: aiNote,
  });
}

// The function the website and the phone actually call:
// it answers the browser's OPTIONS question, then runs handler() and adds
// the CORS headers to whatever it replied.
Deno.serve(async (req) => {

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const response = await handler(req);

  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(corsHeaders)) {
    headers.set(name, value);
  }

  return new Response(response.body, { status: response.status, headers });
});
