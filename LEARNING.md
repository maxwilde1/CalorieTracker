# ESP32 camera initialisation and photo capture
## learnings:
- **#include**	Makes library declarations available, in this case esp32 library
- **#define**	Defines constants or macros for the preprocessor, gives names of functions on esp32 the assigned GPIO pin
- **struct**	Groups multiple related data into one data structure e.g. when used camera_config_t config = {};
- **&config**	Gets the memory address of config - config is the variable, and &config gives the address of the variable config 
- ***photo**	Declares a pointer to a frame buffer. **camera_fb_t *photo = esp_camera_fb_get();** camera_fb_t — a structure defined by the camera library. *photo — declares photo as a pointer. esp_camera_fb_get() — returns the memory address of a captured frame buffer. So photo stores the memory address of the frame buffer, rather than the frame buffer itself.
- **esp_camera_fb_return()**	Returns the frame buffer (where image temporarily stored) to the camera driver, config.fb_count = 1; means only one frame buffer and gets overwritten with every photo taken


# Connecting ESP32 to wifi
## Seperating secrets from main program 
- inside .gitignore simply write the name of the file wishing to be ignored by . In this case = **secrets.h** . github wont allow file called secret.h to be pushed. 
- .h stands for header file commonly used for declarations and configuration that other files can include 
- **include guard** - #ifndef SECRETS_H #define SECRETS_H : SECRETS_H isn't a variable. It's a preprocessor macro. like the GPIO names. if SECRETS_H is not defined, define it. This gets done once on compilation but then not again. This is so declaration or definitons doesnt occur twice, potentially casuing errors

**const char* WIFI_SSID = "YOUR_WIFI_NAME";**
- char = data type respresenting single charcter 
- * = declares pointer variable that points to a string of characters (const char* = pointer to constant character array, meaning the string cannot be modified)
- WIFI_SSD = variable name

#include <WiFi.h> //existing library for wifi connection
#include "secrets.h" //include code from another file (the secrets.h file that contains the wifi credentials)


# Send text over WiFi
Creation of web server: which allows another device (your computer, phone or eventually your CalorieTracker app) to request information from the ESP32, over the same wifi network only. 
- `#include <WebServer.h>`

- `WebServer server(80);` - WebServer — A library class for creating a web server on the ESP32. server — The object (variable) created from that class. 80 — The port number the server listens on (default for HTTP).
- `server.on("/", ...)` — Defines what happens when someone visits the ESP32's homepage (`/`).
- `[]() {}` — Lambda function (unnamed function) that runs when the URL is requested.
- `server.send(200, "text/plain", "Hello from CalorieSense!")` — Sends a successful HTTP response (`200`) containing plain text.
- `server.begin()` — Starts the web server, allowing it to accept connections.

# Send image instead of text over wifi
server.on("/capture", []() {
    
  camera_fb_t *photo = esp_camera_fb_get();


  if (photo == nullptr) {
    server.send(500, "text/plain", "Camera capture failed");
    return;
  }

  server.sendHeader("Content-Disposition", "inline; filename=photo.jpg");
  server.setContentLength(photo->len);
  server.send(200, "image/jpeg", "");

  server.client().write(photo->buf, photo->len);

  esp_camera_fb_return(photo);
});

server.begin();


`server.on("/capture", []() {` — Creates the /capture URL route. When visited, the ESP32 runs the lambda function to capture and send a photo. A lambda is essentially a function you can define directly where it's needed, without giving it a name.


`camera_fb_t *photo = esp_camera_fb_get();` — Creates a pointer called photo to a camera frame-buffer structure (camera_fb_t). The function obtains a captured image and returns its memory address.

`if (photo == nullptr) {` — Checks whether capturing failed. nullptr means the pointer doesn't point to a valid object.

`server.send(500, "text/plain", "Camera capture failed");` — Sends an HTTP 500 error with a plain-text message if the camera fails.

`return;` — Exits the function early, preventing the remaining code from running.

`server.sendHeader("Content-Disposition", "inline; filename=photo.jpg"); `— Adds an HTTP header suggesting the browser display the image directly (inline) and use photo.jpg as its filename if saved.

`server.setContentLength(photo->len);` — Specifies the image size in bytes (photo->len), telling the browser how much data to expect.

`server.send(200, "image/jpeg", "");` — Sends a successful HTTP response (200) with JPEG content type. The empty string means the image bytes will be sent separately.

`server.client().write(photo->buf, photo->len);` — shorthand for `(*photo).len` and `(*photo).buf` Sends the actual image bytes to the connected client. photo->buf points to the image data, and photo->len specifies the number of bytes to send.

`esp_camera_fb_return(photo);` — Returns the frame buffer to the camera driver so its memory can be reused.

`});` — Closes the lambda function and the server.on() call.

`server.begin();` — Starts the ESP32 web server, allowing it to accept incoming HTTP connections.





# Connecting Button to camera
Welded on a button to GPIO 13 pin on the left side and GND on the right side of ESP32 as seen: 
![esp32 with button](image.png)

now to add in the code:
- `const int BUTTON_PIN = 13;` - constant (value which cannot be changed) named BUTTON_PIN with the value 13 (GPIO 13)

- `pinMode(BUTTON_PIN, INPUT_PULLUP);` - pinMode() is an arduino function telling esp32 how to use a particular pin pinMode(pin, mode). Mode = how you want pin to behave. Pin to configure = BUTTON_PIN (13). INPUT_PULLUP tells the ESP32 that GPIO 13 is an internal pull up resistor. Button pressed = low and button released = high, relating to voltage level 

 `if (digitalRead(BUTTON_PIN) == LOW) { Serial.println("Button pressed!"); } ` - digitalRead() is a function that detects whether a GPIO pin is high or low. This is inside the loop so constantly checking whether voltage is low from GPIO 13. 















# Pointers explained 
camera_fb_t *photo = esp_camera_fb_get();


1. camera_fb_t — The data type
This is a struct defined by the ESP32 camera library.

It contains information about a photograph, including:
- buf — Pointer to the actual image data.
- len — Size of the image in bytes.
- width — Image width in pixels.
- height — Image height in pixels.
2. *photo — Declares a pointer variable
Normally, you might write:
int age = 22;


Here, age directly stores the number 22.

But with:
camera_fb_t *photo;


You're creating a variable called photo that stores a memory address rather than a camera_fb_t structure itself.

The * tells C++ that photo is a pointer to a camera_fb_t object.
3. esp_camera_fb_get() — The function
This function is provided by the ESP32 camera library.

It obtains a captured image and returns a pointer to the frame-buffer structure containing information about that image.
4. = — Assigns the returned address
camera_fb_t *photo = esp_camera_fb_get();


This means:
1. Call esp_camera_fb_get().
2. The camera driver obtains a photograph.
3. The function returns the memory address of its frame-buffer structure.
4. Store that address in the pointer variable photo.
5. How do we use the pointer?
Imagine the photograph's frame-buffer structure is stored at memory address 0x2000.
Illustrative memory address and image values.
Because photo is a pointer, we access its fields using ->:
Serial.println(photo->width);  // 640
Serial.println(photo->height); // 480
Serial.println(photo->len);    // 45000


The -> operator means follow the pointer to the structure, then access the specified field.
6. Why use a pointer instead of storing the photograph directly?
Because the camera driver already manages the frame buffer in memory.

Rather than copying it, the function gives us a pointer to access it directly.

This is more efficient, particularly on an ESP32 where memory is limited.

Important: The two meanings of *
In C++, the asterisk can mean different things depending on where it's used.
camera_fb_t *photo;   // Declares a pointer


But:
*photo;               // Dereferences the pointer


Dereferencing means accessing the actual object at the memory address stored in the pointer.










# App Development using Expo Go 
## Expo Go
- 'node -v' to check if nofe.js is downloaded in vs terminal
'npx.cmd create-expo-app@latest mobile' 
- adding on cmd bypasses powershell script restrictions
- npx — Runs a package without requiring a global installation.
- create-expo-app — Expo's tool for creating React Native projects.
- @latest — Uses the latest version of the project creation tool.
mobile — Names the new project folder.
- cd mobile - opens cd file path in vs terminal - this is where packages are to run expo

Expo automatically creates a React Native project template when you run npx create-expo-app.
Here's what matters:
- src/ — Where you write your app's code.
- assets/ — Images, icons and fonts.
- node_modules/ — Downloaded libraries your app uses.
- package.json — Lists libraries and commands for your project.
- package-lock.json — Records exact library versions.
- app.json — App settings (name, icon, etc.).
- tsconfig.json — TypeScript configuration.
- .gitignore — Files Git shouldn't upload to GitHub.
- README.md — Project documentation.
Key point: Expo creates the basic structure so you can focus on building your app.

run **npx.cmd expo start** inside \mobile route of project

# Next steps:
1. Get the ESP32 saving a photograph locally when you press the button.
2. Implement a queue of up to 10 photographs.
3. Connect Supabase and create an upload endpoint.
4. Automatically upload queued photos when connected to Wi-Fi.
4. Analyse photographs using OpenAI.
5. Display the results in your Expo app.



# ESP32-CAM: Saving Photos to microSD

- **`#include "SD_MMC.h"`** — library for accessing the ESP32's microSD card.
- **`#include "FS.h"`** — provides file system operations.
- **`SD_MMC.begin("/sdcard", true)`** — initialises the SD card in 1-bit mode, leaving GPIO13 available for the button.
- **`esp_camera_fb_get()`** — captures a photo into a frame buffer (temporary memory).
- **`SD_MMC.open("/photo.jpg", FILE_WRITE)`** — creates/opens a file for writing.
- **`file.write(photo->buf, photo->len)`** — writes the JPEG image bytes to the file.
- **`file.close()`** — closes the file.
- **`esp_camera_fb_return(photo)`** — releases the camera buffer's memory.

### Project progress
- Formatted microSD card to FAT32.
- Successfully initialised the SD card.
- Physical button now captures and saves a JPEG.
- Removed the unnecessary HTTP web server.

### photo counter - added a counter for photos: photo1, photo2 etc. so photos dont get overwritten, not overwritten after resettign aswell
### web access removal - removed uploading to IP address and ip/capture
### offline mode - removed requirement for wifi to be connected for program to run


# Progress
[x] Set up ESP32-CAM and physical button
[x] Capture photos and save to microSD
[x] Give photos unique filenames
[x] Allow photo capture without Wi-Fi
[ ] Set up Supabase (storage, database and backend function)
[ ] Connect ESP32 to Supabase and upload photos
[ ] Automatically retry failed uploads and delete successfully uploaded photos from SD
[ ] Integrate OpenAI API to estimate calories and nutrients
[ ] Build Expo mobile app to display meals and nutritional data
[ ] Add user authentication and secure API access
[ ] Optimise battery life (Wi-Fi scheduling - attempt to connect to wifi every 15 mins/when button clicked twice maybe?, sleep modes, may need to move button to GPIO pin which wakes device from deep sleep, 13 doesnt do this at the moment)
[ ] Test complete system end-to-end




# Supabase
in supabase: storage -> bucket created named food-photos (cloud folder where JPEG images will be stored)
edge functions -> deploy a new function -> Via editor -> function name = upload-photo 
### test
replaced code with: 
Deno.serve((_req) => {
  return new Response(
    JSON.stringify({ message: "CalorieTracker backend is working!" }),
    {
      headers: { "Content-Type": "application/json" },
    }
  );
});

- Deno.serve() — starts a function that handles incoming HTTP requests.
- _req — represents the incoming request (we aren't using it yet).
- Response — sends a response back to whoever called the function.
- JSON.stringify() — converts a JavaScript object into JSON.

-> click test -> HTTP = POST -> leave request body as is or leave empty -> send request -> check working

Before moving on need to make sure strangers cant upload files to this storage so will use **device-specific secret token** that the esp32 sends with each request

## create a secret in supabase
edge functions-> secrets -> new secret named DEVICE_UPLOAD_TOKEN -> value = make it random

## new code with secrets:
Deno.serve((req) => {
  // Get the token sent by the ESP32
  const providedToken = req.headers.get("x-device-token");

  // Get the correct token stored in Supabase
  const correctToken = Deno.env.get("DEVICE_UPLOAD_TOKEN");

  // Reject requests without the correct token
  if (!correctToken || providedToken !== correctToken) {
    return new Response("Unauthorized", { status: 401 });
  }

  return new Response(
    JSON.stringify({ message: "Device authenticated!" }),
    {
      headers: { "Content-Type": "application/json" },
    }
  );
});

- req.headers.get() reads information sent with an HTTP request.
- Deno.env.get() retrieves a secret stored in Supabase.
- !== means not equal to.
- 401 is the HTTP status code for an unauthorised request.


test with example request body -> should give 401 unauthorised 
test with header x-device-token and header value 'my value' -> 200 OK

## new code 
### test that our backend can receive the actual image data from the ESP32, rather than just a message.

Deno.serve(async (req) => {
  const providedToken = req.headers.get("x-device-token");
  const correctToken = Deno.env.get("DEVICE_UPLOAD_TOKEN");

  if (!correctToken || providedToken !== correctToken) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Read the uploaded photo as binary data
  const photo = await req.arrayBuffer();

  // Check that a photo was actually received
  if (photo.byteLength === 0) {
    return new Response("No photo received", { status: 400 });
  }

  return Response.json({
    message: "Photo received!",
    bytes: photo.byteLength,
  });
});

- async — allows the function to wait for operations.
- await req.arrayBuffer() — reads the incoming binary data (the JPEG).
- photo.byteLength — tells us how many bytes were received.
- 400 — indicates an invalid request.

## new code again
### The previous code only received the photo. The new code saves it to Supabase Storage.

import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  // 1. Check the device token
  const providedToken = req.headers.get("x-device-token");
  const correctToken = Deno.env.get("DEVICE_UPLOAD_TOKEN");

  if (!correctToken || providedToken !== correctToken) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 2. Read the photo
  const photo = await req.arrayBuffer();

  if (photo.byteLength === 0) {
    return new Response("No photo received", { status: 400 });
  }

  // 3. Connect to Supabase Storage
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // 4. Generate a unique filename
  const filename = `${crypto.randomUUID()}.jpg`;

  // 5. Save the photo
  const { error } = await supabase.storage
    .from("food-photos")
    .upload(filename, photo, {
      contentType: "image/jpeg",
    });

  if (error) {
    return new Response(error.message, { status: 500 });
  }

  return Response.json({
    message: "Photo saved successfully!",
    filename: filename,
  });
});

- createClient()	Connects the function to your Supabase project
- SUPABASE_SERVICE_ROLE_KEY	Gives the backend permission to write to private Storage
- crypto.randomUUID()	Creates a unique filename
- .from("food-photos")	Selects your storage bucket
- .upload()	Saves the JPEG to the bucket


### 29/10/26
- back after a few days, supabase got paused so had to resume, may need to upgrade in the future 


## check if photo is JPEG 
for simplicity, security and efficiency 

`const bytes = new Uint8Array(photo); `

`if (`
  `bytes.length < 4 ||`
  `bytes[0] !== 0xFF ||`
  `bytes[1] !== 0xD8 ||`
  `bytes[2] !== 0xFF`
`) {`
  `return new Response("Invalid JPEG image", { status: 400 });   }`

- `Uint8Array(photo)` lets us inspect the individual bytes.
- `0xFF, 0xD8, 0xFF` are the starting bytes normally found in a JPEG file.
- `400` means the request contains invalid data.



# Sending photo to supabase

`#include <HTTPClient.h>` - This lets my ESP32 send HTTP requests to a server.
My ESP32 will eventually use an HTTP POST request to send JPEG data to the upload-photo Edge Function.

`const char* SUPABASE_UPLOAD_URL = "https://YOUR-PROJECT-ID.supabase.co/functions/v1/upload-photo";` 
const char* DEVICE_UPLOAD_TOKEN = "YOUR_DEVICE_TOKEN";
- added in these with appropriate values and links within the #define SECRETS_H function

## Supbase Authentication
### JWT vs Device Token

**Why does Supabase have two authentication methods?**

1. **JWT (JSON Web Token):** Supabase's built-in authentication system. JWTs are commonly used to verify logged-in users.
2. **Device token:** Our own secret password that identifies an authorised ESP32-CAM.

**How our project works:**

- We disable Supabase's built-in JWT verification for the `upload-photo` Edge Function.
- The ESP32 sends its secret token in an HTTP header called `x-device-token`.
- The Edge Function compares that token with `DEVICE_UPLOAD_TOKEN`, securely stored in Supabase.
- If they match → request accepted.
- If they don't match → `401 Unauthorized`.

**Why disable JWT verification?**

Our ESP32 isn't a logged-in user, so it doesn't have a user JWT. Instead, we're using a simpler device-token authentication system.

**Important:** Disabling JWT verification doesn't automatically make uploads unrestricted because our Edge Function still checks the device token. However, the endpoint is publicly reachable, so the token must remain secret and further security measures may be needed for production.

**Key lesson:** Authentication verifies *who or what is making a request*. JWTs and custom device tokens are two different ways of doing this.

## Function whis is called after photo taken called uploadPhoto

//function which is called after the photo is taken, if no wifi, stays on sd card as already done, else opens file
// creates a fucntion that accepts a filename
void uploadPhoto(String filename) {

  // Only attempt uploads when connected to Wi-Fi
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("No Wi-Fi. Photo stays on SD card.");
    return;
  }
String wifiName = WiFi.SSID();
String ipName = WiFi.localIP().toString();
Serial.println("Still connected to Wi-Fi: " + wifiName + " with IP: " + ipName);

  // Open an existing photo from the SD card
  File file = SD_MMC.open(filename, FILE_READ);

  if (!file) {
    Serial.println("Could not open photo!");
    return;
  }

  Serial.print("Ready to upload: ");
  Serial.println(filename);
  Serial.print("Photo size: ");
  Serial.println(file.size());
  file.close();






## Then adding at the end of this for the actual send
Serial.println(file.size());

// Create a secure HTTPS connection
WiFiClientSecure client;
client.setInsecure();  // Testing only: skips certificate verification

HTTPClient http;

// Connect to our Supabase Edge Function
if (!http.begin(client, SUPABASE_UPLOAD_URL)) {
  Serial.println("Could not start HTTP connection.");
  file.close();
  return;
}

// Add the headers expected by our Edge Function
http.addHeader("Content-Type", "image/jpeg");
http.addHeader("x-device-token", DEVICE_UPLOAD_TOKEN);

// Send the JPEG bytes directly from the SD card
int responseCode = http.sendRequest("POST", &file, file.size());

// Check Supabase's response
Serial.print("HTTP response: ");
Serial.println(responseCode);

if (responseCode == 200) {
  Serial.println("Photo uploaded successfully!");
  Serial.println(http.getString());
} else {
  Serial.println("Upload failed. Photo remains on SD card.");
  Serial.println(http.getString());
}

// Close the connections
http.end();
file.close();

- WiFiClientSecure	Creates an HTTPS connection
- HTTPClient	Builds and sends the HTTP request
- http.addHeader()	Adds information such as your device token
- http.sendRequest("POST", &file, file.size())	Streams the JPEG from the SD card to Supabase
- responseCode == 200	Checks whether Supabase reported success
- http.end()	Closes the HTTP connection




## function to list all photos on the sd card
//function to list all the photos on the SD card, prints the names of all files in the root directory of the SD card to the serial monitor.
void listPhotos() {
  File root = SD_MMC.open("/");

  File file = root.openNextFile();

  while (file) {
    //only print the name of the file if it is not a directory and has a .jpg extension
    if (!file.isDirectory() && String(file.name()).endsWith(".jpg")) {
      Serial.println(file.name());
    }
    file = root.openNextFile();
  }

  root.close();
}



## delete photo just taken 
### add onto end of upload photo function
// Only delete the local photo if Supabase confirmed success
if (responseCode == 200) {
  if (SD_MMC.remove(filename)) {
    Serial.println("Deleted from SD card: " + filename);
  } else {
    Serial.println("Failed to delete: " + filename);
  }
}



## upload pending photos 
// Upload all JPEG photos currently on the SD card
void uploadPendingPhotos() {

  // Don't attempt uploads without Wi-Fi
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  // Open the SD card's root directory
  File root = SD_MMC.open("/");

  // Find the first file
  File file = root.openNextFile();

  while (file) {

    if (!file.isDirectory() && String(file.name()).endsWith(".jpg")) {

      String filename = "/" + String(file.name());

      // Close the file before uploading it
      file.close();

      // Reuse our existing upload function
      uploadPhoto(filename);

    } else {
      file.close();
    }

    // Move to the next file
    file = root.openNextFile();
  }

  root.close();
}


## changed to this so no files are skipped

void uploadPendingPhotos() {

  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  while (true) {

    File root = SD_MMC.open("/");
    File file = root.openNextFile();

    String filename = "";

    // Find the first JPEG
    while (file) {

      if (!file.isDirectory() && String(file.name()).endsWith(".jpg")) {
        filename = "/" + String(file.name());
        file.close();
        break;
      }

      file.close();
      file = root.openNextFile();
    }

    root.close();

    // No more photos to upload
    if (filename == "") {
      break;
    }

    uploadPhoto(filename);

    // Stop if the photo is still there (upload or deletion failed)
    if (SD_MMC.exists(filename)) {
      Serial.println("Photo still pending. Stopping retries.");
      break;
    }
  }
}

## upload pending photos - run in loop
### created `bool wasWifiConnected = false;`

  bool wifiConnected = (WiFi.status() == WL_CONNECTED);

  if (wifiConnected && !wasWifiConnected) {
    Serial.println("Wi-Fi connected! Checking for pending photos...");
    uploadPendingPhotos();
  }

  wasWifiConnected = wifiConnected;


### Problem discovered — Battery consumption

The ESP32 currently runs `loop()` continuously, repeatedly checking Wi-Fi status and the physical button.

I questioned whether checking Wi-Fi constantly would waste battery.

**Key learning:** Repeatedly checking `WiFi.status()` isn't the biggest power drain. Keeping the ESP32 processor and Wi-Fi radio awake continuously consumes much more energy.

Checking Wi-Fi only once in `setup()` would reduce unnecessary polling, but would not significantly improve battery life unless the device also enters a low-power state.

There is also a timing issue: Wi-Fi sometimes connects after the five-second startup timeout. A single check could miss that connection.

### Planned solution — Deep sleep

The eventual battery-powered design should:

1. Remain in deep sleep when idle.
2. Wake when the physical button is pressed.
3. Capture and save the photo to the SD card.
4. Attempt Wi-Fi for a limited period.
5. Upload any pending photos if connected.
6. Return to deep sleep.

**Hardware consideration:** GPIO13, currently used for the button, isn't a standard deep-sleep external wake-up pin on the original ESP32. Button wiring may need changing.

### Further improvements
- Test automatic uploads of photos captured offline.
- Replace `client.setInsecure()` with proper HTTPS certificate verification.
- Verify that the full JPEG was written successfully to the SD card.
- Implement deep sleep and measure battery consumption.
- Consider how to retry failed uploads without unnecessary Wi-Fi activity.

**Main takeaway:** A working prototype isn't necessarily an efficient finished product. Power consumption, reliable retries, file handling and security are important parts of embedded-system design.





### Problem Fixed — Camera Uploading Previous Photo

**Problem:** The ESP32-CAM was uploading the previous image rather than the scene currently in front of the camera.

**Cause:** The camera was likely returning an old (stale) frame from its frame buffer.

**Solution:** Capture and discard the first frame, then capture a fresh one.

instead of just: `camera_fb_t *photo = esp_camera_fb_get();`

i did :


```cpp
camera_fb_t *photo = esp_camera_fb_get();

if (photo != nullptr) {
  esp_camera_fb_return(photo);
}

photo = esp_camera_fb_get();
```

**Learning:**
- `esp_camera_fb_get()` retrieves a camera frame buffer.
- `esp_camera_fb_return()` releases that buffer back to the camera driver.
- Discarding the first frame allows us to request a fresher image.

**Result:** Photos now match what the camera is pointing at when the button is pressed.



# CalorieTracker — Development Roadmap

**Last updated:** 29 October 2026

## Current Progress — Working ESP32 Prototype

### Completed
- [x] ESP32-CAM captures photos using a physical button.
- [x] Photos saved to microSD as JPEG files.
- [x] Photos uploaded to Supabase through an Edge Function.
- [x] Successful uploads deleted from the SD card.
- [x] Unique filenames prevent overwriting existing SD photos.
- [x] Camera stale-frame issue fixed by discarding the first frame.
- [x] `listPhotos()` function implemented.
- [x] `uploadPendingPhotos()` function implemented.
- [x] Wi-Fi connection detection added to `loop()`.

**Current status:** Core camera-to-cloud upload works. Offline recovery and automatic pending uploads still need full testing.

---

## Phase 1 — Reliable ESP32 Uploads

- [x] Test taking photos without Wi-Fi.
- [x] Confirm offline photos remain on the SD card.
- [x] Restore Wi-Fi and check automatic uploads.
- [x] Test uploading multiple pending photos.
- [ ] Confirm failed uploads are retained for retrying.
- [ ] Improve Wi-Fi reconnection handling.
- [ ] Handle SD card failures and incomplete photo writes.

**Goal:** Never lose a photo because Wi-Fi is unavailable.

## Phase 2 — Battery Optimisation

- [ ] Choose battery and charging hardware.
- [ ] Investigate deep-sleep-compatible wake-up pins.
- [ ] Implement ESP32 deep sleep.
- [ ] Wake ESP32 using the physical button.
- [ ] Capture and save photos after waking.
- [ ] Connect to Wi-Fi only when needed.
- [ ] Upload pending photos before sleeping.
- [ ] Measure battery consumption and runtime.

**Important learning:** Continuously checking Wi-Fi isn't the main power problem. Keeping the ESP32 processor and Wi-Fi radio awake consumes much more energy.

**Hardware consideration:** GPIO13 isn't suitable for standard external deep-sleep wake-up on the original ESP32.

**Goal:** A portable camera with practical battery life.

## Phase 3 — Secure Cloud Storage

- [ ] Replace `client.setInsecure()` with proper HTTPS certificate verification.
- [ ] Review Supabase Edge Function authentication.
- [ ] Protect device tokens and API keys.
- [ ] Add photo timestamps and metadata.
- [ ] Improve duplicate upload handling.

**Goal:** Secure and reliable cloud communication.

## Phase 4 — Connect the Mobile App

- [ ] Configure Supabase in the Expo React Native app.
- [ ] Add user authentication.
- [ ] Associate uploaded photos with the correct user.
- [ ] Retrieve photos from Supabase Storage.
- [ ] Display uploaded photos in the app.
- [ ] Handle loading and connection errors.

**Goal:** Photos taken on the ESP32 automatically appear in the mobile app.

## Phase 5 — AI Food Recognition

- [ ] Select a vision-capable AI model.
- [ ] Create a secure backend for image analysis.
- [ ] Identify food items from photos.
- [ ] Estimate calories and protein.
- [ ] Allow users to correct food and portion estimates.
- [ ] Save analysed meals to Supabase.

**Important:** AI nutrition estimates will be approximate, especially when portion sizes and ingredients are unclear.

**Goal:** Automatically turn a food photo into a meal record.

## Phase 6 — Complete Mobile App

- [ ] Display daily calorie totals.
- [ ] Display daily protein totals.
- [ ] Show meal history.
- [ ] Add manual food entries.
- [ ] Allow editing and deleting meals.
- [ ] Add daily nutrition goals.
- [ ] Improve app design and usability.

**Goal:** A functional calorie-tracking application.

## Phase 7 — Hardware and Real-World Testing

- [ ] Design a compact enclosure.
- [ ] 3D-print the enclosure.
- [ ] Install battery and charging components.
- [ ] Test image quality in different lighting conditions.
- [ ] Test offline operation over extended periods.
- [ ] Measure actual battery life.
- [ ] Test reliability over several days.

**Goal:** A portable, usable physical product.

---

# Mobile App + AI Integration
allows react native app communciation with supabase:
cd mobile
npx expo install @supabase/supabase-js react-native-url-polyfill


- Source code: Instructions you write that tell your app what to do.
- src: Short for source. Folder containing your app's code.
- lib: Short for library. Folder for reusable code, like your Supabase connection.
- .ts: TypeScript file, used for logic and API connections.
- .tsx: TypeScript file used for React interfaces (screens, buttons, etc.).
For CalorieTracker: src/lib/supabase.ts will connect your mobile app to Supabase, allowing different screens to access your cloud data.



## added in
// Adds URL compatibility for React Native
import 'react-native-url-polyfill/auto';

// Imports Supabase's connection function
import { createClient } from '@supabase/supabase-js';

// Your Supabase project's URL
const supabaseUrl = 'https://hwddccoutsqxadvmknee.supabase.co';

// Your public Supabase API key
const supabaseKey = 'PASTE_YOUR_PUBLISHABLE_KEY_HERE';

// Creates a reusable connection to Supabase
export const supabase = createClient(supabaseUrl, supabaseKey);

and 

// Tests whether the app can communicate with Supabase
export async function testSupabaseConnection() {

  // Requests the list of storage buckets
  const { data, error } = await supabase.storage.listBuckets();

  // Checks whether Supabase returned an error
  if (error) {
    console.log('Supabase error:', error.message);
  } else {
    console.log('Supabase connected!', data);
  }
}


add to index code: 
// Imports React's useEffect hook
import { useEffect } from 'react';

// Imports our Supabase test function
import { testSupabaseConnection } from '../lib/supabase';


## Next step — Set up access to the photos
Your food-photos bucket is private, which is good for security.

We'll eventually use Supabase Authentication so each user can access only their own photos. For now, we can test using a secure backend function.

created code in typescript in supabase names list-photos:
Receives a request from your mobile app.
Checks whether the user is signed in.
Requests photos from your private food-photos bucket.
Returns the filenames as JSON.



## added in code to supabase.ts 
loginUser() — A reusable function for logging in.
email: string — The email must be text.
await — Waits for Supabase to respond.
signInWithPassword() — Checks the email and password against your Supabase user account.
return true/false — Tells the app whether login succeeded.

updated supabase:
AsyncStorage saves the session on your phone.
persistSession: true allows Supabase to restore that session.
autoRefreshToken: true keeps the session valid by refreshing tokens.
AppState manages token refreshing when you switch between apps.





## Update — 11 November 2026: Supabase Authentication & Photo API

### What I built
- **User authentication:** Added Supabase email/password login to the Expo app, with persistent sessions using AsyncStorage.
- **Private photo storage:** Created a user-specific folder in the `food-photos` bucket using the authenticated user's UID.
- **Row Level Security (RLS):** Added a Storage SELECT policy so users can only access photos in their own folder.
- **Edge Function (`list-photos`):** Created a secure API that verifies the user's JWT and retrieves their photos.
- **Signed URLs:** Updated the API to generate temporary image links valid for 1 hour, without making the bucket public.
- **Photo gallery:** Added code to fetch and display photos in the Expo app using `Image` and `ScrollView`.
- **Expo SDK:** Upgraded dependencies and resolved the Expo Go SDK compatibility issue.

### What I learnt
- **JWT:** A token used to verify a logged-in user's identity.
- **RLS:** Database/storage rules that restrict which files users can access.
- **Edge Functions:** Server-side TypeScript functions that act as APIs.
- **Signed URLs:** Temporary links for accessing private files.
- **React state (`useState`):** Stores data and updates the interface when it changes.
- **AsyncStorage:** Keeps users logged in after restarting the app.
- **`Promise.all()`:** Runs multiple asynchronous operations and waits for all results.

### Current progress
ESP32 → Supabase Storage → Authenticated Edge Function → Signed URLs → Expo App

**Verified:** All 3 ESP32 photos are returned successfully with signed URLs.

**Next:** Confirm photos display in the app, then integrate AI calorie and protein estimation.




## Update — 12 November 2026: OpenAI Vision Integration

### What I built
- **OpenAI API:** Created an API key and stored it securely in Supabase Edge Function Secrets.
- **`analyse-photo` Edge Function:** Built a server-side API that retrieves private food photos and sends them to OpenAI.
- **GPT-4.1 mini:** Integrated a vision-capable AI model to estimate calories and protein from photographs.
- **Image processing:** Converted JPEG images into Base64 so they can be sent to the OpenAI API.
- **AI prompt:** Added system and user messages instructing the model to identify food and return structured JSON.
- **Mobile integration:** Added an `analysePhoto()` function in `supabase.ts` to call the Edge Function.
- **App interface:** Added an Analyse Photo button underneath each image, with loading states and nutrition results.
- **Testing:** Successfully analysed food photographs and displayed AI-generated estimates in the iPhone app.

### What I learnt
- **API keys:** Secret credentials used to authenticate requests to external services.
- **Environment variables:** Securely store API keys on the server using `Deno.env.get()`.
- **Base64:** Converts binary image data into text that can be included in an API request.
- **HTTP POST:** Sends information to a server, such as the filename of a photo to analyse.
- **System prompts:** Instructions defining how the AI should behave and format its response.
- **JSON responses:** Structured data that the app can read and display.
- **Async/await:** Handles asynchronous operations such as downloading photos and waiting for AI responses.
- **React state:** Stores AI results temporarily and updates the interface automatically.

### Current architecture

ESP32-CAM → Supabase Storage → `analyse-photo` Edge Function → OpenAI API → Expo iPhone App

### Current progress
- [x] Capture food photos using ESP32-CAM
- [x] Upload photos to Supabase
- [x] Authenticate users securely
- [x] Display private photos in the iPhone app
- [x] Analyse food photographs using OpenAI
- [x] Display estimated calories and protein
- [ ] Save nutrition results permanently in Supabase
- [ ] Build daily calorie and protein totals
- [ ] Automatically analyse new ESP32 uploads

### Next step
Create a `meals` PostgreSQL table in Supabase with Row Level Security (RLS) to save AI results permanently and associate them with individual users.

**Important:** AI nutrition estimates are approximate, especially when portion sizes or ingredients are not clearly visible.





CalorieTracker — Learning Update (12 November 2026)
1. Saving AI analyses in Supabase PostgreSQL
Previously, OpenAI's nutrition estimate only existed in React state. That meant it disappeared when the app restarted. We now store meals permanently in the public.meals PostgreSQL table.

Each record contains a unique id, the signed-in user's user_id, photo_filename, food_name, calories, protein_g, optional notes, created_at, and eaten_at.

Key idea: React state is temporary app memory; PostgreSQL persists data across sessions. Supabase Row Level Security (RLS) limits users to their own records.
saveMeal() and getSavedMeals()
- saveMeal(filename, analysis) gets the current user using supabase.auth.getUser(), then saves the AI result to meals.
- getSavedMeals() reads the user's saved records, ordered newest first.
- On login, loadSavedMeals() converts database rows into an object keyed by photo filename so the gallery can display previous results.
- PostgreSQL NUMERIC values can arrive as strings, so Number(meal.calories) and Number(meal.protein_g) make calculations reliable.
2. Preventing duplicate meals with UPSERT
We added a unique database constraint on (user_id, photo_filename). The combination identifies one meal record per photo per user.
const { error } = await supabase
  .from('meals')
  .upsert(
    {
      user_id: user.id,
      photo_filename: filename,
      food_name: analysis.food_name,
      calories: analysis.calories,
      protein_g: analysis.protein_g,
      notes: analysis.notes,
    },
    { onConflict: 'user_id,photo_filename' }
  );
- insert() always attempts a new row.
- upsert() inserts a row if it doesn't exist, or updates the matching row if it does.
- onConflict specifies which unique columns determine a match.
- Re-analysing the same photo should update the existing meal rather than double-count it.
- You can check by comparing the table's row count and the record's id before and after re-analysis.
3. Calculating daily calories and protein
We added getDailyTotals(date = new Date()) in mobile/src/lib/supabase.ts.

It creates a local start-of-day timestamp and the start of the next day, queries meals within that interval, then sums the nutrition values.
const { data, error } = await supabase
  .from('meals')
  .select('calories, protein_g')
  .gte('eaten_at', start.toISOString())
  .lt('eaten_at', end.toISOString());

const totals = (data ?? []).reduce(
  (total, meal) => ({
    calories: total.calories + Number(meal.calories),
    protein_g: total.protein_g + Number(meal.protein_g),
  }),
  { calories: 0, protein_g: 0 }
);
New concepts:
- .gte() means greater than or equal to; .lt() means less than. Together they select one day without including midnight of the next day.
- toISOString() converts a JavaScript date to a standard UTC timestamp for the database query. The day boundaries are calculated in the device's local timezone first.
- .reduce() processes an array and accumulates a result, here the sum of calories and protein.
- React useState() stores the displayed totals. refreshDailyTotals() retrieves fresh totals after login and after a meal is saved.
The home screen now displays Today's Calories and Today's Protein above the photo gallery. This feature was tested successfully.
4. created_at versus eaten_at
We added an eaten_at TIMESTAMPTZ column to the meals table. Existing meals were backfilled from created_at, and new records default to NOW().
- created_at: when the database record was first created.
- eaten_at: intended to represent when the food was eaten.
- TIMESTAMPTZ: a PostgreSQL timestamp with timezone-aware handling.
- DEFAULT NOW(): Supabase automatically fills in the current database time when a new meal is inserted without an explicit value.
Important limitation: Supabase cannot yet know the real eating time. Currently eaten_at generally reflects the time the meal was saved (or the original created_at for older records), not necessarily when the photo was taken or the food was eaten. Re-analysis via UPSERT should preserve the existing eaten_at because the update payload does not overwrite it.

Planned improvement: Have the ESP32 record the photo capture timestamp, use it as the default eaten_at, and allow manual corrections in the app. This assumes food is photographed close to eating time.
5. Retrieving meals for the daily food diary
We added getMealsByDate(date = new Date()), which filters public.meals by eaten_at between the selected day's start and the next day's start.
const { data, error } = await supabase
  .from('meals')
  .select('*')
  .gte('eaten_at', start.toISOString())
  .lt('eaten_at', end.toISOString())
  .order('eaten_at', { ascending: false });
- .select('*') retrieves all columns.
- .order('eaten_at', { ascending: false }) puts the most recent meal first.
- getDailyTotals() returns aggregate numbers; getMealsByDate() returns the individual meal records.
The new diary UI in mobile/src/app/index.tsx uses a SavedMeal TypeScript type and todayMeals React state. refreshFoodDiary() fetches the meals, and .map() renders a card for each meal containing its name, calories, protein and eating time.
{todayMeals.map((meal) => (
  <View key={meal.id}>
    <Text>{meal.food_name}</Text>
    <Text>{Math.round(Number(meal.calories))} kcal</Text>
    <Text>{Math.round(Number(meal.protein_g))} g protein</Text>
    <Text>
      {new Date(meal.eaten_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })}
    </Text>
  </View>
))}
New concepts:
- A TypeScript type describes the shape of a database row.
- .map() transforms an array into a list of React components.
- key={meal.id} gives each rendered row a stable identity.
- toLocaleTimeString('en-GB', ...) displays the stored timestamp as a readable local time.
- useEffect(..., [loggedIn]) loads saved data when login state changes.
- After a successful save, both refreshDailyTotals() and refreshFoodDiary() should run so the screen stays current.
- On logout, private diary state should be cleared alongside photos and analyses.
6. Current project flow
1. ESP32-CAM captures a food photo and uploads it to private Supabase Storage.
2. The authenticated app requests photos using the list-photos Edge Function and displays signed image URLs.
3. The user taps Analyse Photo.
4. The analyse-photo Edge Function uses OpenAI Vision to estimate food name, calories, protein and notes.
5. saveMeal() UPSERTs the estimate into PostgreSQL.
6. The app refreshes today's calorie/protein totals and the food diary.
7. Saved analyses can be reloaded after restarting the app.
7. Progress and next tasks
Confirmed working: authentication, secure photo listing, OpenAI analysis, persistent meal saving, duplicate protection and daily calorie/protein totals.

Implemented; test on iPhone: today's food diary (the diary UI was just added, but its on-device result has not yet been confirmed).

Future tasks: ESP32 capture timestamps and editable meal dates; choosing past dates in the diary; editing/deleting meals; calorie/protein targets; handling loading and database errors clearly; and improving the app layout.

## Update — 3 December 2026: Date Navigation in the Food Diary

### What I built
- A `◀ Today ▶` row above the totals so I can move the diary back and forward one day at a time.
- The calorie and protein totals and the food diary now follow the selected day, not just today.
- Headings change to match: "Today's Calories" / "Today's Food Diary" on today, and "Calories" / "Food Diary – Yesterday" (or a date such as "Tue 1 Dec") on other days.
- The ▶ button is disabled on today, because there can be no meals in the future.

### Why
Until now the app could only ever show today. To look at history (a Phase 1 roadmap item) the screen needs to know *which day* it is showing. The database functions `getDailyTotals(date)` and `getMealsByDate(date)` already accepted a date, so only `mobile/src/app/index.tsx` had to change.

### Important technical concepts

**1. One piece of state drives the whole screen**
```tsx
const [selectedDate, setSelectedDate] = useState(new Date());
```
`selectedDate` is the single source of truth for "which day am I looking at". The buttons only change this value. The totals and meals are then reloaded because of it.

**2. `useEffect` with a dependency list**
```tsx
useEffect(() => {
  if (loggedIn) {
    selectedDateRef.current = selectedDate;
    refreshDailyTotals(selectedDate);
    refreshFoodDiary(selectedDate);
  }
}, [loggedIn, selectedDate]);
```
The array at the end means: run this after login, and again whenever `loggedIn` or `selectedDate` changes. Before this change the loading effect only listed `[loggedIn]`, so it ran once after login. I split it in two so saved AI analyses (`loadSavedMeals`) still load only once, while the totals and diary reload per day.

**3. Moving a date by whole days**
```tsx
const newDate = new Date(selectedDate);   // copy, never change the original
newDate.setDate(newDate.getDate() + offset);
```
`setDate` handles month and year boundaries for us (1 Dec minus 1 day becomes 30 Nov). I copy the date first because React state should never be changed directly: you create a new value and pass it to `setSelectedDate`.

**4. Comparing days with `isSameDay()`**
Two `Date` objects almost never have exactly the same time, so `===` is useless for "same day". The helper compares the year, month and day-of-month separately and ignores the time. `formatDayLabel()` uses it to print "Today" or "Yesterday".

**5. Default parameters**
```tsx
async function refreshFoodDiary(date: Date = selectedDate) { ... }
```
If no date is passed in, the function uses the selected day. That is why the existing calls after saving a meal still work unchanged.

**6. `useRef` and ignoring slow, out-of-date answers**
Imagine tapping ◀ twice quickly. Two requests go out; if the older one (for the day you've already left) finishes last, it would overwrite the screen with the wrong day's meals under the wrong label. To prevent that, each refresh function checks after its `await`:
```tsx
if (!isSameDay(date, selectedDateRef.current)) return;
```
A *ref* (`useRef`) holds a value that can change without redrawing the screen, and always holds the latest value. A normal variable inside an `async` function would still hold the value from when the function started, so it could not tell us that the user has since moved on. This kind of bug is called a **race condition**.

### How it works (the flow)
1. Tap ◀ → `changeDay(-1)` → `setSelectedDate(yesterday)`.
2. React redraws and sees `selectedDate` changed → the effect runs.
3. The effect asks Supabase for yesterday's totals and meals.
4. When the answers arrive (and are still for the selected day), the state is updated and the screen redraws.

### What I learned
- Put the "what am I showing?" choice in one piece of state and let everything else follow from it.
- A dependency list on `useEffect` decides *when* code re-runs.
- Dates are awkward: copy them before changing them, and compare days by their parts, not with `===`.
- Async requests can finish in a different order than they started.

### Limitations and future improvements
- Day boundaries use the phone's local time, as before.
- If the app stays open past midnight, "Today" is worked out each time the screen redraws; navigating or reloading refreshes it.
- You can only step one day at a time. A calendar date picker (needs an extra package) could come later.
- A failed database request still looks like an empty day. Better error handling is a separate roadmap item.
- Meals saved while viewing another day still get an `eaten_at` of "now", so they appear on today, not the day being viewed. Editing meal times is a later roadmap item.

### How to test it yourself
1. Start the app: `cd mobile` then `npx.cmd expo start --tunnel -c`.
2. Log in. You should see "Today" with today's totals and diary, and ▶ greyed out.
3. Tap ◀. The label becomes "Yesterday" and the totals and diary change to that day's meals (or "No meals recorded on this day.").
4. Keep tapping ◀ to older days, then tap ▶ back to today.
5. Tap ◀ quickly several times. The label and meals should always end up matching.
6. On today, analyse a photo. The totals and diary should update as before.


## Update — 3 December 2026: Deleting Meals

### What I built
- A **Delete** button on every meal card in the food diary.
- Pressing it shows a confirmation ("Delete this meal?") with Cancel and Delete.
- On confirm, the meal is removed from the `meals` table, and the daily totals, the diary and the photo gallery results all refresh.
- The photo itself is NOT deleted. It stays in storage and in the gallery, and can be analysed again later.

### Why
AI estimates are sometimes wrong, and photos get taken by accident. I need a way to remove a bad meal so it stops counting towards my daily totals. (Editing meals is the next step.)

### Important technical concepts

**1. `deleteMeal()` in `supabase.ts`**
```ts
const { data, error } = await supabase
  .from('meals')
  .delete()
  .eq('id', id)
  .select('id');
```
- `.delete()` removes rows, and `.eq('id', id)` limits it to the one meal with that id. Without `.eq()` a delete would target every row it is allowed to touch, so the filter matters.
- `.select('id')` at the end asks Supabase to send back the rows it deleted.

**2. Row Level Security can fail silently**
If RLS has no DELETE policy, Supabase does not return an error. It simply deletes zero rows. So the function checks *both* things:
```ts
if (error) return false;                       // the database complained
if (!data || data.length === 0) return false;  // no error, but nothing was deleted
```
Without the second check the app would say "deleted" while the meal was still there. Lesson: "no error" does not always mean "it worked".

If delete is ever blocked, the fix is a DELETE policy, run in the Supabase SQL editor:
```sql
create policy "Users can delete their own meals"
on public.meals for delete to authenticated
using (auth.uid() = user_id);
```
It means: a logged-in user may delete a row only when the row's `user_id` is their own id.

**3. `Alert.alert` with buttons**
```tsx
Alert.alert('Delete this meal?', 'message', [
  { text: 'Cancel', style: 'cancel' },
  { text: 'Delete', style: 'destructive', onPress: async () => { ... } },
]);
```
The third argument is an array of buttons. `style: 'destructive'` shows the button in red on iPhone, and `onPress` is the code that runs when it is tapped. Confirming before a delete matters because a deleted row cannot be brought back.

**4. `try ... finally`**
```tsx
setDeletingMealId(meal.id);
try {
  ...delete and refresh...
} finally {
  setDeletingMealId(null);
}
```
Code in `finally` always runs, even if there was an early `return` or an error. This guarantees the button is never left stuck on "Deleting...".

**5. Preventing double taps**
`deletingMealId` state remembers which meal is being deleted. While it is not `null`, every Delete button is disabled. This avoids sending two delete requests for the same meal.

**6. Keeping every copy of the data in sync**
The same meal appears in three places on screen: the daily totals, the diary list, and the gallery result under the photo (the `analyses` state). After a delete, all three must be refreshed:
```tsx
await refreshDailyTotals();
await refreshFoodDiary();
await loadSavedMeals();   // rebuilds the gallery results from the database
```
Reloading from the database keeps it simple: the database is the single source of truth, so the screen cannot drift away from it.

### How it works (the flow)
1. Tap Delete → `handleDeleteMeal(meal)` shows the confirmation.
2. Tap Delete again → `deleteMeal(meal.id)` asks Supabase to delete that row.
3. If a row was really deleted, the totals, diary and gallery are reloaded; otherwise an error message is shown.

### What I learned
- A database call can "succeed" without doing anything, so check how many rows were affected.
- `finally` is the safe place for cleanup such as re-enabling a button.
- Show a confirmation before any action that cannot be undone.
- When the same data appears in several places, reload it from the one source of truth.

### Limitations and future improvements
- Deleting is permanent: there is no undo or "recently deleted" list.
- The Delete button also appears on past days, so old meals can be deleted too.
- Deleting a meal does not delete its photo from storage.
- Re-analysing the photo later creates a new meal with an eaten time of "now".

### How to test it yourself
1. Start the app: `cd mobile` then `npx.cmd expo start --tunnel -c`, and log in.
2. Analyse a photo so there is a test meal in today's diary. Note today's totals.
3. Tap Delete on that meal, then Cancel. Nothing should change.
4. Tap Delete again, then confirm. The meal should disappear, the totals should drop by its amounts, and the result under its photo in the gallery should disappear too.
5. If you see "Could not delete", the database is probably blocking deletes. Add the DELETE policy above in the Supabase SQL editor and try again.


## Update — 3 December 2026: Fixing Black Text on a Black Background (Dark Mode)

### What went wrong
On my iPhone in dark mode, the app's background turned black but the text stayed black, so nothing could be read. The login boxes had the opposite problem: their text was hard-coded white, which would be invisible in light mode.

### Why it happened
- `app.json` has `"userInterfaceStyle": "automatic"`, so the app follows the phone's light or dark setting.
- The navigation theme in `_layout.tsx` changes the background to dark, but it does not change the colour of plain React Native `<Text>`, which is always black by default.
- Hard-coding a colour such as `'#FFFFFF'` only works in one of the two modes.

### The fix (in `mobile/src/app/index.tsx`)
```tsx
function useThemeColors() {
  const scheme = useColorScheme();            // 'dark', 'light' or null
  return Colors[scheme === 'dark' ? 'dark' : 'light'];
}

function Text({ style, ...props }: TextProps) {
  const colors = useThemeColors();
  return <RNText style={[{ color: colors.text }, style]} {...props} />;
}
```
- `useColorScheme()` is a React Native hook that tells us whether the phone is in light or dark mode.
- `Colors` (from `constants/theme.ts`) holds one set of colours for each mode.
- I renamed React Native's `Text` to `RNText` when importing, then wrote our own `Text` that wraps it and adds the right colour. All 21 existing `<Text>` elements picked up the fix without being edited one by one.
- The login text boxes now use `colors.text` instead of a fixed white.

### Concepts
- **Custom hook:** a function whose name starts with `use` that calls other hooks. `useThemeColors` packages "get the right colours" so any component can reuse it.
- **Wrapper component:** a component that renders another one with extra behaviour added. `{ style, ...props }` takes out `style` and passes everything else straight on.
- **Style arrays:** `style={[a, b]}` merges styles, and later items win. Putting our colour first lets a caller's own `color` still override it.
- **Never hard-code a colour that must work in both modes.** Take it from a theme instead.

### Limitations
- Only text and the login boxes are themed. Buttons use the iPhone's default blue, which is readable on both backgrounds. The grey card borders (`#888888`) work on both.
- The `explore.tsx` template screen was not changed.

### How to test it
1. Restart with `npx.cmd expo start --tunnel -c`.
2. In dark mode, all text should be white on black.
3. Switch the iPhone to light mode (Settings > Display & Brightness) and check the text turns black on white.


## Update — 3 December 2026: Editing Meals

### What I built
- An **Edit** button next to Delete on every diary card.
- Pressing it turns the card into three text boxes (name, calories, protein) with **Cancel** and **Save** buttons.
- Save checks the values, updates the meal in the database, then refreshes the totals, the diary and the result under the photo in the gallery.
- Only the name, calories and protein can be changed. The photo, notes and eaten time are left alone.

### Why
The AI's estimates are only approximate. If it calls my chicken wrap a burger, or guesses the portion badly, I need to correct the numbers so my daily totals are right.

### Important technical concepts

**1. `updateMeal()` in `supabase.ts`**
```ts
const { data, error } = await supabase
  .from('meals')
  .update({ food_name, calories, protein_g })
  .eq('id', id)
  .select('id');
```
- `.update()` changes only the columns we list. The other columns (`photo_filename`, `notes`, `eaten_at`) keep their values.
- `.eq('id', id)` limits the change to this one meal.
- As with delete, `.select('id')` returns the rows that changed. If it comes back empty, nothing was updated (Row Level Security can block an update without an error), so the function returns `false`.
- `saveMeal()` uses `upsert()` (insert or update by photo). Editing uses `update()` by `id`, because we are changing a row that already exists.

**2. Text boxes hold text, not numbers**
```tsx
const [editCalories, setEditCalories] = useState('');
<TextInput value={editCalories} onChangeText={setEditCalories} keyboardType="decimal-pad" />
```
A `TextInput` is a *controlled input*: React state holds what it shows (`value`), and every keystroke calls `onChangeText` to update that state. The state is a string, so it is converted with `Number(...)` only when saving.

**3. Validating input before saving**
```tsx
const calories = Number(caloriesText);
if (caloriesText === '' || !Number.isFinite(calories) || calories < 0) { ...show an alert... }
```
- `Number('')` is `0`, so an empty box would silently become 0. The empty check catches that.
- `Number('abc')` is `NaN` ("not a number"). `Number.isFinite()` rejects `NaN` and infinity.
- Some keyboards use a comma as the decimal point, so `.replace(',', '.')` turns `12,5` into `12.5` first.
- Never trust what a user types. Check it before it reaches the database.

**4. One card is edited at a time**
`editingMealId` holds the id of the meal being edited (or `null`). Each card asks `editingMealId === meal.id` to decide whether to show the text boxes or the normal view. This is *conditional rendering* using the ternary `condition ? A : B`.

**5. Closing the editor when it could get stuck**
While one card is open, the Edit and Delete buttons on all cards are disabled. If I then moved to another day, that card would leave the screen but `editingMealId` would stay set, leaving every button disabled. So `changeDay()` calls `cancelEditing()` first, and logging out also clears it. Whenever a piece of state means "something is in progress", ask what could end that something without going through the normal path.

**6. Reload from the database after saving**
Just like delete, a successful save calls `refreshDailyTotals()`, `refreshFoodDiary()` and `loadSavedMeals()`, so every place the meal appears shows the new values.

### How it works (the flow)
1. Tap Edit → `startEditing(meal)` stores the meal's id and copies its values into the boxes.
2. Change the values and tap Save → `handleSaveEdit(meal)` validates them.
3. If valid → `updateMeal()` writes the change; the editor closes and the screen reloads.
4. If invalid, or the database refuses → an alert explains, and the editor stays open so nothing typed is lost.

### What I learned
- Controlled inputs: state is the single source of truth for what the text box shows.
- Typed text must be converted and validated before it is used as a number.
- `update()` changes chosen columns of one row; `upsert()` inserts or updates based on a unique key.
- Disabling buttons and cleaning up state stops the UI getting into a stuck state.

### Limitations and future improvements
- **Re-analysing overwrites edits:** pressing Analyse Photo on a photo whose meal was edited saves a fresh AI estimate over my changes. A warning, or skipping re-analysis of edited meals, could come later.
- The eaten date and time cannot be edited yet. That is a separate roadmap item.
- The AI's `notes` text is not editable.
- The on-screen keyboard may cover the text boxes on small phones.

### How to test it yourself
1. Start the app: `cd mobile` then `npx.cmd expo start --tunnel -c`, and log in.
2. Tap Edit on a meal. The boxes should hold its current values, and the other Edit and Delete buttons should be greyed out.
3. Tap Cancel. Nothing should change.
4. Edit again: change the calories (for example 500 to 650) and Save. The card, the daily total, and the result under the photo in the gallery should all show the new values.
5. Try empty boxes, letters, or a negative number. You should get an alert, and nothing should be saved.
6. Open Edit, then tap ◀ to another day and back. The buttons should not stay greyed out.
7. If you see "Could not save", the database may block updates. Tell me and I'll give you a policy to add.


## Update — 8 December 2026: Running the App in a Browser (and the `window is not defined` Error)

### What happened
I ran `npx.cmd expo start --web` to test the app on my computer without scanning a QR code. The server crashed with `ReferenceError: window is not defined`.

### Why it happened
- `app.json` had `"web": { "output": "static" }`. In this mode Expo **pre-renders** every page ahead of time using Node.js (called *server-side rendering*, or SSR) so the page arrives ready-made.
- Node.js is not a browser, so browser-only things such as `window` and `localStorage` do not exist there.
- Supabase is set up to save the login with AsyncStorage. In the browser, AsyncStorage uses `window.localStorage`. During pre-rendering, Supabase tried to read the saved login, found no `window`, and crashed.
- The phone app never pre-renders, so it was never affected.

### The fix
In `mobile/app.json` I changed `"output": "static"` to `"output": "single"`. "Single" means a *single-page app*: the browser downloads the app and runs it itself, with no pre-rendering in Node, so `window` always exists.

### Concepts
- **Server-side rendering (SSR):** building the page on a server before sending it. It is good for search engines and loading speed, but your code must not touch browser-only things while it runs there.
- **Single-page app (SPA):** the browser runs everything. This suits an app behind a login, which does not need to be found by search engines.
- Code that works on a phone can fail on the web because the two places provide different things. Always read the first line of an error: `window is not defined` tells you the code is running somewhere with no browser.

### Limitations
- Alert popups (`Alert.alert`) do nothing in a browser, so the delete confirmation and the validation messages will not appear on the web version. Test those on the phone.
- The web version is only a convenience for quick layout and logic checks.

### How to test it
1. In the VS Code terminal, stop any running server with `Ctrl+C`.
2. In the `mobile` folder run `npx.cmd expo start --web`.
3. A browser tab should open at `http://localhost:8081` showing the login screen.


## Update — 8 December 2026: Editing When a Meal Was Eaten

### What I built
- The Edit form now has a **When eaten** row with a native iPhone date and time picker.
- The picker starts on the meal's current time and cannot be set in the future.
- If I move a meal to a different day, the diary jumps to that day, so the meal does not seem to vanish.

### Why
`eaten_at` is set to the moment a photo is analysed, not when the food was eaten. A photo analysed days later counted towards the wrong day. Now I can correct it. (The proper long-term fix is the ESP32 recording the real photo time.)

### Important technical concepts

**1. A new package: `@react-native-community/datetimepicker`**
I installed it with `npx.cmd expo install ...`. Using `expo install` (not plain `npm install`) picks the version that works with my Expo SDK. It is added to `package.json`, and the code is stored in `node_modules`.
```tsx
<DateTimePicker
  value={editEatenAt}
  mode="datetime"          // date AND time
  display="compact"        // small buttons that open a popup
  maximumDate={new Date()} // nothing in the future
  onChange={(_event, date) => { if (date) setEditEatenAt(date); }}
/>
```
Like a text box, it is a *controlled* component: the `value` comes from state and `onChange` updates it.

**2. An optional field with `?`**
```ts
changes: { food_name: string; ...; eaten_at?: string }
```
The `?` means `eaten_at` may be left out. `updateMeal()` adds it to the update only when it was given:
```ts
if (changes.eaten_at) { fields.eaten_at = changes.eaten_at; }
```
So editing only the name never touches the stored time.

**3. Comparing dates**
`dateA === dateB` compares two different objects, so it is almost never true. To see whether a time changed I compare milliseconds:
```ts
editEatenAt.getTime() !== new Date(meal.eaten_at).getTime()
```
Only a really changed time is sent to the database.

**4. Spreading an optional property**
```ts
...(timeChanged && { eaten_at: editEatenAt.toISOString() })
```
If `timeChanged` is true, this adds `eaten_at` to the object. If false, it adds nothing. `toISOString()` turns a Date into text such as `2026-12-07T13:30:00.000Z` (UTC), which is what the database expects for a timestamp.

**5. Validating the time**
The picker already blocks future dates, but I check again when saving (with one minute of slack), because a screen limit should never be the only protection.

**6. Following the meal to its new day**
```ts
if (timeChanged && !isSameDay(editEatenAt, selectedDate)) { setSelectedDate(newDay); }
```
Changing `selectedDate` makes the effect from the date-navigation feature reload the totals and diary, so I did not need to write new loading code. I also keep the current time of day in `newDay`. If I used the meal's own time, going forward a day at a time could be blocked by the "no future dates" check in `changeDay()` when that time is later than now.

### How it works (the flow)
1. Tap Edit → the picker shows the meal's current time.
2. Change the date or time, then tap Save → the values are checked.
3. The update is sent (including `eaten_at` only if it changed).
4. Same day: the totals and diary reload. Different day: the screen switches to that day.

### What I learned
- `expo install` adds a package at a version that suits my Expo version.
- Compare dates with `getTime()`, not `===`.
- Send only what changed.
- Reuse existing behaviour: changing one piece of state (`selectedDate`) triggered all the reloading.

### Limitations and future improvements
- The picker is for iPhone (Expo Go). It does not work in the browser version.
- The diary card shows only the time of day, not the date, because the selected day is shown at the top.
- Re-analysing a photo keeps the corrected time, but still overwrites an edited name and numbers.
- A later improvement is for the ESP32 to record the real capture time automatically.

### How to test it yourself
1. Start the app (`npx.cmd expo start --tunnel` in `mobile`) and log in.
2. Tap Edit on a meal. The "When eaten" row should show the meal's current date and time.
3. Change only the time (for example 13:00) and Save. The meal should stay on the same day with the new time.
4. Edit again and set the date to yesterday, then Save. The screen should jump to yesterday, showing the meal there, and today's totals should drop.
5. Tap ▶ to go back to today and check the meal is no longer there.
6. Try to pick a time in the future. The picker should not let you.
7. Edit only the name of a meal and Save. Its time should not change.


## Update — 8 December 2026: Error Handling, Log Out, Daily Goals and Password Recovery

Four features were added together. Each has its own part below.

### Part 1 — Loading and error states

**What was wrong:** when a database request failed, `getMealsByDate()` returned an empty list, so the screen said "No meals recorded" and looked exactly like a day with no meals. Failed totals were silently ignored.

**The fix**
- `getMealsByDate()` and `getSavedMeals()` now return `null` when the request FAILS, and a list (possibly empty) when it works. `getDailyTotals()` already returned `null` on failure.
- A new state holds the status of the day: `const [dayStatus, setDayStatus] = useState<'loading' | 'error' | 'ready'>('loading')`.
- One function, `refreshDay()`, loads the totals and the meals together:
```tsx
const [totals, meals] = await Promise.all([getDailyTotals(date), getMealsByDate(date)]);
if (totals === null || meals === null) { setDayStatus('error'); return; }
```
- The screen now shows "Loading your meals..." while waiting, and a red "Couldn't load your meals" box with a **Try again** button when it fails. The totals show `…` while loading and `—` on error. "No meals recorded" only appears when the status is `'ready'`.
- When you change day, the old day's meals and totals are cleared straight away, so one day's numbers are never shown under another day's label.
- A failed `getSavedMeals()` no longer wipes the results under the photos; the old ones stay.

**Concepts**
- **Union type:** `'loading' | 'error' | 'ready'` means the value can only be one of those three words. TypeScript warns if I mistype one.
- **`Promise.all([a, b])`:** starts both requests at once and waits for both, which is faster than doing them one after another.
- **Make failure visible:** returning `null` for "failed" and `[]` for "nothing there" lets the screen show different messages for different situations.
- **Replacing two functions with one:** `refreshDailyTotals()` and `refreshFoodDiary()` were always called together, so they became `refreshDay()`. This also means one status for both.

**How to test:** turn on airplane mode, then tap ◀ to change day. You should see the red error box and `—` in the totals, never "No meals recorded". Turn airplane mode off and tap Try again.

### Part 2 — Log out

- `logoutUser()` in `supabase.ts` calls `supabase.auth.signOut()`.
- A red **Log out** button sits at the top right, with a confirmation ("Log out?").
- I did not need to change the screen by hand. The login listener from earlier (`onAuthStateChange`) notices there is no session any more, sets `loggedIn` to false and clears private data (photos, meals, totals, goals).
- **Concept:** one place (the listener) reacts to the login state, so every way of logging out or in (button, expired session, password reset) behaves the same.

**How to test:** tap Log out, then Log out again to confirm. You should land on the login screen with nothing from the last session visible.

### Part 3 — Daily calorie and protein goals

**New database table.** Goals need somewhere to be stored, so I added a `user_goals` table (one row per user). It is created by running this in the Supabase SQL editor:
```sql
create table public.user_goals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  calorie_goal integer check (calorie_goal is null or calorie_goal > 0),
  protein_goal_g integer check (protein_goal_g is null or protein_goal_g > 0),
  updated_at timestamptz not null default now()
);

alter table public.user_goals enable row level security;

create policy "Users can read their own goals"
  on public.user_goals for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can add their own goals"
  on public.user_goals for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can change their own goals"
  on public.user_goals for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```
- `primary key` on `user_id` means each user can have only one row.
- `references auth.users(id) on delete cascade` ties the row to a real user, and removes it if that user is deleted.
- `check (... > 0)` makes the database itself refuse a goal of 0 or less.
- Row Level Security (RLS) plus the three policies mean a user can only read, add or change their own row. There is deliberately no delete policy.

**The code**
- `getGoals()` returns `null` if the request failed, or the goals (with `null` for any goal not set). It uses `.maybeSingle()`, which gives one row or `null` without an error when there is no row yet.
- `saveGoals()` uses `upsert` with `onConflict: 'user_id'`: it inserts the first time and updates after that.
- A **Goals** button opens a small form with two boxes. Leaving a box empty means "no goal". The helper `parseGoal()` turns the text into a whole number and rejects anything that is not sensible.
- Under each daily total there is a progress bar and a label such as "800 kcal left of 2000" or "150 kcal over 2000".
```tsx
const percent = Math.min(100, Math.max(0, (total / goal) * 100));
<View style={{ width: `${percent}%`, backgroundColor: over ? '#d32f2f' : '#2e7d32' }} />
```
The grey bar is one `View`, and the coloured fill is a second `View` inside it whose width is a percentage. `Math.min(100, ...)` stops the bar overflowing, and it turns red when over the goal. No new package was needed.

**Concepts:** database constraints, RLS policies, `upsert`, optional values (`null`), and building a progress bar from percentage widths.

**How to test:** run the SQL above, tap Goals, enter 2000 and 120, and Save. Bars should appear under the totals. Check a day with meals, then go over the goal (for example set a goal of 100 kcal) and check the bar turns red and says "over". Empty a box and Save to remove that goal.

### Part 4 — Password recovery with an emailed code

**Why not the normal link?** Supabase's reset email contains a link that opens a web page, which my app does not have (that is why the page would not load). Handling that link inside a phone app needs "deep links", which are fiddly and unreliable in Expo Go. Instead the app uses the *code* method, which needs no link.

**The flow**
1. On the login screen tap **Forgot password?** and enter the email. `sendPasswordResetCode()` calls `supabase.auth.resetPasswordForEmail(email)`.
2. Supabase emails a code. Type the code and a new password.
3. `resetPasswordWithCode()` calls `verifyOtp({ email, token, type: 'recovery' })`. A valid code logs the user in. Then `updateUser({ password })` saves the new password.
- The function returns `'ok'`, `'bad-code'` or `'password-not-saved'`, so the screen can show the right message.

**One setting is needed in Supabase:** the email must actually contain the code. In the Supabase dashboard go to **Authentication > Email Templates > Reset Password** and put `{{ .Token }}` in the message, for example: `Your CalorieTracker code is {{ .Token }}`. Without it the email only has the link.

**Concepts:** OTP (one-time password), why a sensitive action must be confirmed through something only the account owner has (their email inbox), and that a verified code temporarily gives a login session, which is what allows the password change.

**Limitations**
- Supabase's built-in email sender allows only a few emails per hour, and they may land in spam.
- Codes expire after a short time.
- The password rule is a 6-character minimum (Supabase's default).

**How to test:** after editing the email template, log out, tap Forgot password?, enter your email, check your inbox (and spam) for the code, enter it with a new password, and check you are logged in. Then log out and log back in with the new password.

### What I learned overall
- Separating "failed" from "empty" makes an app far less confusing.
- One listener for the login state keeps every screen in step.
- Security rules (RLS) belong in the database, not just in the app.
- Choose the approach that works in the environment you actually have (Expo Go cannot easily use email links).

### Limitations
- Alerts do not appear in the browser version, so test these on the phone.
- The home screen now has more on it. If it gets crowded, the next improvement is a proper settings screen or tabs.


## Correction — 8 December 2026: Password Recovery Is Switched Off For Now

### What I found
Part 4 above said to put `{{ .Token }}` into the Reset Password email template. That was wrong for my setup. In the Supabase dashboard, **Authentication > Email Templates** shows the banner "Set up custom SMTP to edit templates". With Supabase's built-in email sender, the templates cannot be edited, so the reset email only ever contains a link (which has no page to open in my app) and never the code.

### What I did
- The code for the "Forgot password?" flow is finished and stays in the project, but the button is hidden by a switch at the top of `index.tsx`: `const PASSWORD_RECOVERY_ENABLED: boolean = false;`
- For now, a forgotten password can be reset by running a short SQL command in the Supabase SQL editor (this app has one user, me).

### To switch it on later
1. Set up a custom SMTP email sender in Supabase (Authentication > Emails > SMTP settings). Free options exist, such as Brevo or Resend.
2. Edit the Reset Password template so it contains `{{ .Token }}`.
3. Change `PASSWORD_RECOVERY_ENABLED` to `true`.
Custom SMTP will also be needed anyway before real users sign up, because the built-in sender only allows a few emails an hour.

### What I learned
- A **feature switch** (a true/false constant) lets finished code sit in the project without being visible to users.
- Check what a hosted service allows on its free default settings before designing around it.
- Say plainly when an earlier instruction was wrong, and correct the record. I kept the original entry and added this note, so the history stays honest.


## Update — 8 December 2026: Automatic Food Analysis on Upload (Phase 2)

### What I built
- The `upload-photo` Edge Function now analyses each photo itself, straight after it is saved, and stores the meal in the `meals` table. The meal is already in the app when I open it, with no need to press Analyse Photo.
- Photos are now saved into the owner's folder (`<user id>/<random>.jpg`). Before, they were saved at the top level of the bucket, where the app and `analyse-photo` could not see them.
- The AI also says whether the photo is food (`is_food`). Photos of a wall, a table and so on are kept but create no meal.
- All three Edge Functions are now saved in the project under `supabase/functions/`, so they are under version control. Before, they existed only inside Supabase.

### Why
The goal of the project is to track food with as little manual effort as possible. Pressing a button on the ESP32 should be enough.

### Important technical concepts

**1. Edge Functions run on Supabase's servers, not my phone**
They are written in TypeScript for **Deno**, a runtime similar to Node.js. `Deno.serve(handler)` runs `handler` for every request. The code I edit in the project folder does nothing until it is **deployed** (pasted into the Supabase dashboard, or sent with the Supabase CLI).

**2. Secrets**
Settings such as `OPENAI_API_KEY` live in Supabase's secrets and are read with `Deno.env.get("NAME")`. They are never written in the code or sent to GitHub. I added `DEVICE_OWNER_USER_ID` (which user the ESP32's photos belong to) and an optional `AUTO_ANALYSE` switch (set to `off` to stop automatic analysis without changing code).

**3. Who owns a photo? The device has no login**
The ESP32 proves itself with a shared token (`x-device-token`), but a token does not say *which user* it belongs to. With one user, the simplest answer is one secret holding my user id. With many users, a `devices` table linking tokens to users would be needed.

**4. The service role key bypasses Row Level Security**
`upload-photo` uses `SUPABASE_SERVICE_ROLE_KEY`, which ignores RLS. That is why it can write a meal for a user who is not logged in. It is safe only because it stays on the server and the function checks the device token first. The id is also checked against a UUID pattern, because it becomes part of a file path (this blocks tricks like `../`).

**5. Background work with `EdgeRuntime.waitUntil()`**
```ts
EdgeRuntime.waitUntil(analyseAndSaveMeal(...));
return Response.json({ message: "Photo saved successfully!", filename });
```
The OpenAI call takes a few seconds. `waitUntil` lets it carry on *after* the reply has been sent, so the ESP32 is not kept waiting (and does not time out). The reply keeps the same format as before, so the ESP32 code needed no changes.

**6. Never pay twice: idempotency**
Before calling OpenAI, the function checks whether a meal already exists for that photo. If the check itself fails, it stops. The final save uses `upsert` with `ignoreDuplicates: true`. An operation that is safe to repeat is called *idempotent*.

**7. Never trust the AI's answer**
The reply is checked before saving: `is_food` must be true or false, the name must be real text, calories must be between 0 and 10,000 and protein between 0 and 1,000. Anything else is thrown away. The AI is a helper, not an authority.

**8. Failing safely**
`analyseAndSaveMeal` never throws. If OpenAI is down or the answer is bad, it logs the problem and stops, and the photo is still saved and the ESP32 still gets "success".

**9. Testing without the real services**
I could not use the real Supabase or OpenAI from here, so I tested with a *fake network*: the test replaces `fetch` with a function that returns pretend answers. It checked 14 cases: a food photo, a non-food photo, a duplicate, the kill switch, silly numbers, a missing or bad owner id, a wrong token, a non-JPEG file and OpenAI being down. All passed. Fake tests prove the logic, not the live setup, so the real test is pressing the ESP32 button after deploying.

**10. Keep a backup before changing a live system**
The old version of the function is saved as `index.previous.txt` (a `.txt` so it can never be deployed by accident).

### How it works (the flow)
1. Press the ESP32 button → it sends the photo with its device token.
2. `upload-photo` checks the token and that the file is a JPEG, then saves it to `<owner id>/<random>.jpg`.
3. It replies "Photo saved successfully!" straight away.
4. In the background it checks no meal exists, asks OpenAI, and checks the answer.
5. If it is food, the meal is saved (`eaten_at` is filled in by the database as the current time). The app shows it the next time it loads that day.

### What I learned
- A server function and the app that uses it must agree on conventions (here: the `<user id>/` folder). The old upload code did not, so uploads never reached the gallery without being moved by hand.
- Do slow work after replying.
- Make repeated actions harmless, and check anything an AI returns.
- Put server code in version control, and keep a way back.

### Limitations and future improvements
- `eaten_at` is the time the photo *reached Supabase*. If the ESP32 was offline, that is later than when the food was eaten. Phase 3 (the ESP32 sending the real capture time) fixes this.
- The diary does not refresh by itself while the app is open. Reload the app or change day to see new meals.
- `list-photos` returns at most 100 photos in name order (the names are random), so once there are many photos the gallery may not show the newest. It should sort newest first.
- Each automatic analysis costs a small amount of OpenAI credit. Photos taken in quick succession (like the early 5-second test) would all be analysed. Setting `AUTO_ANALYSE` to `off` stops it.
- Old photos uploaded at the bucket's top level are not visible to the app.

### How to switch it on and test it
1. Supabase > **Authentication > Users**: copy your user's UID.
2. **Edge Functions > Secrets**: add `DEVICE_OWNER_USER_ID` with that UID. Do this BEFORE step 3, because the new code refuses uploads without it.
3. **Edge Functions > upload-photo > Code**: replace the code with the contents of `supabase/functions/upload-photo/index.ts` and deploy.
4. Photograph some food with the ESP32 and wait about 15 seconds.
5. Open the app: the meal should be in today's diary. If not, check the function's **Logs** for "Meal saved automatically" or an error.
6. Photograph a wall: the photo appears in the gallery but no meal is created.


---

## Tabs, summaries and pull-to-refresh

### What we built
1. The app is now split into four **tabs**: Today (the diary), Photos, Summary and Settings.
2. **Pull-to-refresh**: drag down on Today, Photos or Summary to reload.
3. The Photos tab shows the **newest photo first** (this needs the `list-photos` function redeployed).
4. The Summary tab shows the last 7 or 30 days: average calories and protein, days logged, days within your goals, and a bar chart.
5. Goals and Log out moved to the Settings tab.

### How it works
- **One big file became several small ones.** `index.tsx` had grown to about 1,800 lines. Each tab is now its own file in `src/app/` (Expo Router turns every file in that folder into a screen). Shared code moved out: `lib/helpers.ts` (date and goal maths), `lib/types.ts`, `components/app-text.tsx` (the dark-mode Text), `components/screen.tsx` (the scrolling page with pull-to-refresh) and `components/login-screen.tsx`.
- **The login gate moved to `_layout.tsx`.** It shows the login screen when logged out and the tabs when logged in. Because the tabs only exist while logged in, logging out removes them and everything they held, so nothing private is left behind.
- **A context shares the goals.** Today, Summary and Settings all need the goals. `lib/goals-context.tsx` loads them once, and every tab reads them with `useGoals()`. When Settings saves new goals, the other tabs update straight away.
- **Tabs stay alive when you switch.** A tab does not reload just because you went to another one. So each tab uses `useFocusEffect`, which runs every time the tab comes back into view, and reloads its data. The first focus is skipped because the screen has just loaded.
- **Summary** makes one request (`getMealsInRange`) for the whole period, adds the meals up per day, and works out the stats from those totals. Only days with at least one meal count towards averages, otherwise a day you forgot to log would drag the average to zero. The calorie goal is treated as a limit (a day counts if it is at or under it), and the protein goal as a minimum (a day counts if it reaches it).
- The chart is drawn with plain Views, so no chart library was needed. It uses one colour, a dashed goal line, and you can tap a bar to read that day's numbers.

### What I learned
- Split a big file when it gets hard to find things. Moving code is safest when the code itself stays the same.
- A shared value used by several screens belongs in a context, not copied into each screen.
- Screens in tabs are not recreated, so they need a way to notice they were revisited.
- Charts do not need a library for something this simple.

### Limitations and future improvements
- The Android and web tab icons are still the template's two sample pictures. iPhones use proper icons.
- The Summary reloads when you open it or pull down. It does not update by itself while you stare at it.
- The summary does not break calories down by meal type or show carbs and fat.

### How to test it
1. Start the app (`npx.cmd expo start --tunnel -c` from the `mobile` folder) and log in. You should see four tabs along the bottom.
2. **Today**: change day with the arrows, edit and delete a meal as before. Pull down to refresh.
3. **Photos**: open it, and pull down. Photos load by themselves. Analyse one, then go to Today: the meal should be there.
4. **Summary**: switch between 7 and 30 days and between Calories and Protein. Tap a bar to see that day.
5. **Settings**: change a goal and save, then check the progress bars on Today and the goal line on Summary. Log out should return you to the login screen.
6. **Newest-first photos**: in Supabase, open Edge Functions > list-photos > Code, replace it with `supabase/functions/list-photos/index.ts` from this project and deploy.

---

## Profile, usual activity and a daily calorie estimate

**What was added:** Settings has a new "About you" card (weight, age, height, sex and a 0-10 "usual activity" slider). From those it estimates how many calories you need a day, with a "Use as my calorie goal" button. The Today tab has a new activity picker (Nothing / Light / Average / Higher / Heavy) that raises or lowers that one day's calorie goal.

**New database tables.** Run this once in the Supabase SQL editor:
```sql
create table public.user_profile (
  user_id uuid primary key references auth.users(id) on delete cascade,
  weight_kg numeric(5,1) check (weight_kg is null or (weight_kg >= 30 and weight_kg <= 300)),
  age integer check (age is null or (age >= 18 and age <= 100)),
  height_cm numeric(5,1) check (height_cm is null or (height_cm >= 120 and height_cm <= 230)),
  sex text check (sex is null or sex in ('male', 'female')),
  activity_level integer check (activity_level is null or (activity_level >= 0 and activity_level <= 10)),
  updated_at timestamptz not null default now()
);

alter table public.user_profile enable row level security;

create policy "Users can read their own profile"
  on public.user_profile for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can add their own profile"
  on public.user_profile for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can change their own profile"
  on public.user_profile for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  level integer not null check (level >= 0 and level <= 4),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.daily_activity enable row level security;

create policy "Users can read their own daily activity"
  on public.daily_activity for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can add their own daily activity"
  on public.daily_activity for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users can change their own daily activity"
  on public.daily_activity for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```
- `user_profile` is one row per user (like `user_goals`). `daily_activity` is one row per user **per day**, because its primary key is the pair `(user_id, day)`.
- The `check` rules let the database itself refuse silly values, such as an age of 5 or an activity level of 40.
- Row Level Security (RLS) means each person can only see and change their own rows.

**The calorie estimate** (`src/lib/calories.ts`).
- **BMR** (basal metabolic rate) is the energy your body uses just to stay alive. The Mifflin-St Jeor formula estimates it: `10 x weight(kg) + 6.25 x height(cm) - 5 x age`, then `+ 5` for men or `- 161` for women.
- That is multiplied by an **activity multiplier** to get the calories that keep your weight steady. Level 0 is x1.20 and level 10 is x1.90, in equal steps.
- The estimate is for adults, so age must be 18 to 100. It is a rough guide, not medical advice.
- All the numbers and descriptions live in `calories.ts`, so they are easy to change.

**The 0-10 slider** (`src/components/activity-slider.tsx`). React Native has no built-in slider, so it is drawn with plain Views. A `PanResponder` turns finger movement into a number. Because the PanResponder is created only once, it reads the latest width and `onChange` from refs, otherwise it would use stale values from the first render. The `-` and `+` buttons make it easy to set exactly, and screen readers can increase or decrease it too.

**The daily picker** (`src/app/index.tsx`).
- "Average" means a normal day *for you*, which is the level set in Settings. If you usually work out for an hour every day and did, choose Average.
- The adjustments are worked out from your own details (`dayAdjustments()` in `calories.ts`). A day's calories differ from your usual day by `(day multiplier - usual multiplier) x resting calories (BMR)`. "Nothing" uses the "no movement" multiplier, "Light" is halfway between that and your usual level, and "Higher" / "Heavy" are 2 and 4 slider steps above it. So someone with a high usual activity level loses more calories on a "Nothing" day than someone with a low one. (A first version used the same fixed amounts for everyone, -300 for Nothing, which was far too small for a very active person. The fixed numbers in `DAY_ACTIVITY` are now only a fallback until "About you" is filled in.)
- The choice is saved per day in `daily_activity`, and the calorie progress bar on Today uses the adjusted goal.
- The Summary tab still uses your normal calorie goal for every day.
- **Concept:** the screen shows your tap immediately (an "optimistic" update), then saves it. If saving fails it goes back and tells you. A ref (`activityTouched`) stops a slow load from overwriting a tap, and the check on `selectedDateRef` stops an answer for an old day appearing on a new one.

**How to test**
1. Run the SQL above in Supabase.
2. Settings: fill in the four details, move the slider, check the estimate changes, then press Save details and Use as my calorie goal.
3. Today: tap Higher and check the calorie goal changes (e.g. 2000 becomes 2250). Switch days and back to check it is remembered. Tap Average to return to your normal goal.

### Future idea: a weight goal (lose / maintain / gain) with a "how fast?" estimate

**Not built yet.** This is a plan for later, written down with the research behind it so it is not forgotten.

**The plan**
1. Add a choice in Settings: lose, maintain or gain weight. Maintain is what the app does now (the estimate on the "About you" card).
2. For lose or gain, let the person pick a daily deficit or surplus (for example 100, 250 or 500 kcal a day below or above their estimate), and show roughly how fast their weight would change.
3. Keep it adults only (age 18+), which the app already enforces.

**What the research says about "how fast"**
- The common rule of thumb says a deficit of about **3,500 kcal is needed per pound** lost, which is about **7,700 kcal per kg** (32.2 MJ per kg). It dates back to Wishnofsky's 1950s work and was worked out from very low calorie diet studies.
- Researchers have shown that this rule **overestimates** the weight actually lost, in most studies they checked.
- The main reason: it treats the deficit as fixed. In reality, as you lose weight your body burns less (both at rest and when moving), so the same daily deficit gets smaller over time and weight loss **slows down**.
- The energy needed per kg also **depends on the person**: people with more body fat need a larger total deficit per kg lost than leaner people, because more of what they lose is fat.
- The US National Institutes of Health built a more accurate **dynamic model** (Hall et al., *The Lancet*, 2011), published as the free **NIH Body Weight Planner**. It takes weight, sex, age, height and activity and predicts weight over time. NIH says it is for adults aged 18 or over and is not medical advice.

**What this means for the example "100 kcal a day less takes about a month to lose a kg"**
That is faster than even the simple rule gives. 100 kcal x 30 days = 3,000 kcal, which is only about 0.4 kg by the 3,500 rule, and the research says real weight loss is usually *less* than that. A better example for the app to show would be:

| Daily deficit | Days per kg by the simple rule (best case) |
|---|---|
| 100 kcal | about 77 days |
| 250 kcal | about 31 days |
| 500 kcal | about 15 days (roughly 0.45 kg a week) |

Treat these as an **upper limit on the speed**, not a promise. These are plain arithmetic from the 7,700 kcal per kg rule and are not taken from a study.

**How I would build it**
- Show the result as "up to about X kg a month, and probably slower as the weeks go on", not as a fixed date.
- For better numbers, base the maths on the equations in the NIH model instead of the straight-line rule. The equations are published as a PDF on the NIH site (see the sources).
- Warn when a deficit looks too large. The sources above say nothing about safe minimum calorie levels, so research those separately (for example NHS or NICE guidance) before choosing a limit.
- Weight *gain* needs its own check, because the extra weight can be muscle as well as fat. I have not researched that yet.

**Sources**
- Hall KD, Sacks G, et al. "Quantification of the effect of energy imbalance on bodyweight." *The Lancet*, 2011. https://pmc.ncbi.nlm.nih.gov/articles/PMC3880593
- Hall KD. "What is the required energy deficit per unit weight loss?" *Int J Obes*, 2008. https://pmc.ncbi.nlm.nih.gov/articles/PMC2376744
- Hall KD, Chow CC. "Why is the 3500 kcal per pound weight loss rule wrong?" *Int J Obes*, 2013. https://pmc.ncbi.nlm.nih.gov/articles/PMC3859816
- Thomas DM et al. 3,500 kcal rule compared with seven supervised weight loss experiments, *Int J Obes*, 2013. https://www.doi.org/10.1038/ijo.2013.51
- NIH (NIDDK) Body Weight Planner and its research page. https://www.niddk.nih.gov/research-funding/at-niddk/labs-branches/laboratory-biological-modeling/integrative-physiology-section/research/body-weight-planner

---

## Adding meals by hand, and putting the app on the web

### Add a meal (food the ESP32 did not photograph)

**What it does.** On the Today tab, "+ Add a meal" opens a form with a photo (taken or chosen on the phone), a title, a description, calories, protein and "when eaten". Any mix works:
- Photo, title and/or description only: OpenAI estimates calories and protein.
- Calories typed in, nothing else missing: the meal is logged straight in, no AI.
- Calories typed in but no protein: only the protein is estimated.
- Numbers you type are **never changed** by the AI.

**New pieces**
- `supabase/functions/add-meal/index.ts`: a new Edge Function. It checks who is logged in, checks every field, asks OpenAI only if something is missing, saves the photo in the person's own photo folder, then saves the meal. If saving the meal fails it removes the photo again, so no orphan photos are left.
- `addMeal()` in `src/lib/supabase.ts`: calls that function. When the server replies with an error, the message is read from `error.context` so the person sees the real reason (for example "That photo does not look like food").
- `src/components/add-meal-form.tsx`: the form.
- `expo-image-picker`: the package that opens the camera or photo library. It must be installed once with `npx expo install expo-image-picker`.

**Database change.** A meal without a photo has no `photo_filename`, so that column must allow empty values. Run once in the Supabase SQL editor:
```sql
alter table public.meals alter column photo_filename drop not null;
```
The unique rule on `(user_id, photo_filename)` still works: the database treats each empty value as different, so many hand-typed meals are fine.

**Concepts**
- A photo is sent to the function as **base64**: the picture turned into text so it fits inside JSON. The picker is asked for `quality: 0.5` to keep the file small.
- The function uses the person's login to find out WHO they are, then uses the more powerful service key only to write into THAT person's own folder and rows.
- A hand-added meal with a photo shows in the Photos tab as already analysed, because the meal row stores the photo's filename.

### Running the app as a website (Vercel)

- `npx expo export -p web` turns the app into a static website in the `dist` folder (ignored by git).
- `mobile/vercel.json` tells Vercel how to build it and to send every address to `index.html`, so refreshing on a page like `/photos` still works. `mobile/public/` is copied into `dist`, which is why it also holds a `vercel.json` (and `_redirects` for Netlify).
- **Fixed for the web:** React Native's `Alert.alert()` does nothing in a browser, so pop-ups, Delete confirmations and Log out confirmations would silently fail. All screens now call `showAlert()` (`src/lib/show-alert.ts`), which uses the normal pop-up on a phone and `window.alert` / `window.confirm` in a browser. Expo picks `show-alert.web.ts` automatically on the web, the same way it picks `date-time-field.web.tsx` for the date picker.
- **Concept:** a file ending in `.web.tsx` / `.web.ts` replaces the normal file on the website only.

---

## Web fix: CORS and the narrow header

**The problem.** The website showed "Couldn't load your photos" even though the phone app worked.

**Why.** A browser is careful about one page calling a server at a different address. Before the real request it sends a small "may I?" request (called a *preflight*, method OPTIONS). If the server does not answer with the right `Access-Control-Allow-*` headers, the browser blocks the real call. This rule is called **CORS**. Phone apps are not browsers, so they never ask.

**The fix.** `list-photos`, `analyse-photo` and `add-meal` now answer the OPTIONS question and add the CORS headers to every reply. The real work moved into a `handler()` function, and a small `Deno.serve` wrapper around it adds the headers.

**Verify JWT must be OFF** for functions the website calls. The preflight carries no login, so with the toggle on, Supabase's gateway rejects it before our code runs. This stays safe because each function checks the user's login itself with `getUser`.

**`upload-photo`** needs no CORS: only the ESP32 calls it, and it is not a browser. It is protected by the `x-device-token` secret instead.

**Header layout.** The brand name was in the same row as four tabs, which overflowed a phone-width page. It now sits on its own row above the tabs, and the tabs share the width equally (`flex: 1`).
