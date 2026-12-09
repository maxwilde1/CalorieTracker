
// Imports the Supabase client library
import { createClient } from 'npm:@supabase/supabase-js@2';

// Runs whenever the API receives a request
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

  // Checks that the request uses GET
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }

  // Reads the user's authentication token
  const authHeader = req.headers.get('Authorization');

  // Rejects requests without a token
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response('Unauthorized', { status: 401 });
  }

  // Creates a Supabase client using the caller's identity
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: {
        headers: { Authorization: authHeader },
      },
    }
  );

  // Verifies the token belongs to a signed-in user
  const { data: { user }, error: authError } =
    await supabase.auth.getUser(authHeader.slice(7));

  if (authError || !user) {
    return new Response('Unauthorized', { status: 401 });
  }

  // Gets the unique ID of the authenticated user
  const userId = user.id;

  // Lists photos inside that user's personal folder
  const { data, error } = await supabase.storage
    .from('food-photos')
    // Newest first, so the latest photo is at the top of the Photos tab
    .list(userId, {
      limit: 100,
      offset: 0,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error) {
     return Response.json({ error: error.message }, { status: 403 });
    }





// Removes Supabase's empty folder placeholder
// and keeps only JPEG images
const photos = (data ?? []).filter((file) =>
  file.name.toLowerCase().endsWith('.jpg') ||
  file.name.toLowerCase().endsWith('.jpeg')
);

// Creates a temporary access link for each photo
const photosWithUrls = await Promise.all(
  photos.map(async (file) => {

    // Builds the full storage path
    // Example: USER_ID/photo1.jpg
    const filePath = `${userId}/${file.name}`;

    // Creates a signed URL valid for 1 hour (3600 seconds)
    const { data: signedData, error: signedError } =
      await supabase.storage
        .from('food-photos')
        .createSignedUrl(filePath, 3600);

    // Reports any problems generating the URL
    if (signedError || !signedData) {
      console.log('Signed URL error:', signedError?.message);
      return null;
    }

    // Returns the filename and temporary image URL
    return {
      name: file.name,
      url: signedData.signedUrl,
    };
  })
);

// Removes any photos that failed to get a URL
const validPhotos = photosWithUrls.filter(
  (photo) => photo !== null
);

// Sends the photo details back to the mobile app
return Response.json({ photos: validPhotos });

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
