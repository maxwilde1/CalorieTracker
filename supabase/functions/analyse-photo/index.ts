
import { createClient } from 'npm:@supabase/supabase-js@2';

// This function runs on Supabase's server, not your phone.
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

  // Only accept POST requests.
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed' },
      { status: 405 }
    );
  }

  // Get the logged-in user's authentication token.
  const authHeader = req.headers.get('Authorization');

  if (!authHeader?.startsWith('Bearer ')) {
    return Response.json(
      { error: 'Not logged in' },
      { status: 401 }
    );
  }

  // Create a Supabase client using the user's permissions.
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: {
        headers: { Authorization: authHeader },
      },
    }
  );

  // Verify the token and identify the user.
  const { data: { user }, error: authError } =
    await supabase.auth.getUser(authHeader.slice(7));

  if (authError || !user) {
    return Response.json(
      { error: 'Invalid login' },
      { status: 401 }
    );
  }

  // Read the photo filename sent by the mobile app.
  let body;

  try {
    body = await req.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON' },
      { status: 400 }
    );
  }

  const filename = body?.filename;

  // Only allow a JPEG filename, not a folder path.
  if (
    typeof filename !== 'string' ||
    !/^[a-zA-Z0-9_-]+\.jpe?g$/i.test(filename)
  ) {
    return Response.json(
      { error: 'Invalid photo filename' },
      { status: 400 }
    );
  }

  // Build the path using the VERIFIED user's ID.
  // The app cannot choose another user's folder.
  const photoPath = `${user.id}/${filename}`;

  // Download the photo from private Supabase Storage.
  const { data: photo, error: photoError } =
    await supabase.storage
      .from('food-photos')
      .download(photoPath);

  if (photoError || !photo) {
    return Response.json(
      { error: 'Photo not found or access denied' },
      { status: 404 }
    );
  }

  // Convert the JPEG into base64 for the OpenAI API.
  const bytes = new Uint8Array(await photo.arrayBuffer());

  // Reject unexpectedly large images (10 MB maximum).
  if (bytes.length > 10 * 1024 * 1024) {
    return Response.json(
      { error: 'Photo is too large' },
      { status: 413 }
    );
  }

  // Convert binary bytes to a base64 string.
  let binary = '';

  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }

  const base64 = btoa(binary);

  // Read the secret API key from Supabase.
  const apiKey = Deno.env.get('OPENAI_API_KEY');

  if (!apiKey) {
    return Response.json(
      { error: 'OpenAI API key not configured' },
      { status: 500 }
    );
  }

  // Ask OpenAI to estimate the food's nutrition.
  const aiResponse = await fetch(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4.1-mini',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You estimate food nutrition from photographs. ' +
              'Base the estimate on what is actually visible in THIS photo, ' +
              'not on typical portions. ' +
              'Identify each separate food or drink item. For each one, judge ' +
              'how much of the plate or container it covers and estimate its ' +
              'weight in grams. ' +
              'Use visible cues for scale: a standard dinner plate is about ' +
              '26 to 27 cm across, and also use cutlery, glasses, cups and hands. ' +
              'Return JSON containing items (an array with one entry per item, ' +
              'each with name (string), grams (number), calories (number) and ' +
              'protein_g (number)), food_name (a short name for the whole meal), ' +
              'calories (number, the total of the items), protein_g (number, the ' +
              'total of the items) and notes (string). ' +
              'Write ONE short sentence in notes giving your main assumption, ' +
              'for example: Assumed a 26 cm dinner plate. ' +
              'Do not add general disclaimers or hedging.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Estimate calories and protein for this food photo.',
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:image/jpeg;base64,${base64}`,
                  detail: 'high',
                },
              },
            ],
          },
        ],
      }),
    }
  );

  // Handle API errors without exposing secrets.
  if (!aiResponse.ok) {
    console.error('OpenAI request failed:', aiResponse.status);

    return Response.json(
      { error: 'AI analysis failed' },
      { status: 502 }
    );
  }

  const aiData = await aiResponse.json();

  // Extract the JSON returned by the AI model.
  try {
    const result = JSON.parse(
      aiData.choices[0].message.content
    );

    return Response.json({ analysis: result });
  } catch {
    return Response.json(
      { error: 'Could not read AI result' },
      { status: 502 }
    );
  }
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
