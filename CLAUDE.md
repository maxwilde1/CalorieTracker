# AGENTS.md — CalorieTracker

## 1. Project Overview

CalorieTracker is a personal hardware and software project that automatically tracks food consumption using an ESP32-CAM, AI image analysis and a mobile application.

The long-term goal is to create a wearable camera-based calorie tracker that minimises manual food logging.

This is also a learning project. I want to develop my understanding of software engineering, databases, APIs, AI integration, mobile development and embedded systems.

## 2. Development Instructions

- Work through the project one manageable step at a time.
- Read existing code before making changes.
- Edit and save the relevant files directly rather than asking me to copy and paste code.
- Explain what you intend to change before implementing significant changes.
- Explain what was changed, why it was changed and how it works afterwards.
- Use clear, beginner-friendly explanations without unnecessary technical jargon.
- Add useful comments to the code to support my learning.
- Do not overengineer solutions.
- Preserve existing working functionality.
- Ask for approval before major architectural changes, destructive operations or introducing paid services.
- Do not automatically commit or push changes to GitHub without my permission.
- Test changes where possible and explain how I can test them myself.
- Be transparent about errors, limitations and assumptions.
- Do not move on to the next development milestone until I confirm that the current one works.

## 3. Technology Stack

### Hardware
- ESP32-CAM AI Thinker
- Physical capture button connected to GPIO13
- MicroSD card
- Wi-Fi connectivity
- Future battery-powered operation using deep sleep

### Frontend
- React Native
- Expo
- Expo Router
- TypeScript
- Expo Go for testing on iPhone

### Backend
- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Storage
- Supabase Edge Functions using Deno and TypeScript
- Row Level Security (RLS)

### Artificial Intelligence
- OpenAI API
- GPT-4.1-mini for food image analysis
- Structured JSON nutrition estimates

### Development Environment
- Windows
- Visual Studio Code
- PowerShell
- Git and GitHub
- Node.js

## 4. System Architecture

The current application follows this process:

1. ESP32-CAM captures a food photo.
2. The photo is uploaded to Supabase Storage through an Edge Function.
3. The user logs into the mobile application.
4. The application retrieves the user's private photos using signed URLs.
5. The user selects a photo for AI analysis.
6. A Supabase Edge Function sends the image to OpenAI.
7. OpenAI estimates the food name, calories, protein and additional notes.
8. The analysis is returned to the mobile application.
9. The meal is saved in PostgreSQL.
10. The application retrieves saved meals and calculates daily nutrition totals.

## 5. Important Files

- `mobile/src/app/index.tsx` — Main mobile application screen and user interface.
- `mobile/src/lib/supabase.ts` — Supabase connection, authentication and database functions.
- `LEARNING.md` — Documentation of what I have learned throughout the project.
- `AGENTS.md` — Project context and development instructions.

Inspect the repository to identify other relevant files rather than assuming their locations.

## 6. Supabase Architecture

Supabase project name: CalsTracker

Storage bucket: `food-photos`

The bucket is private. Photos are organised into folders based on authenticated user IDs.

Existing Edge Functions:

- `upload-photo` — Receives photos from the ESP32.
- `list-photos` — Retrieves authorised photos and generates temporary signed URLs.
- `analyse-photo` — Retrieves an image and sends it to OpenAI for nutritional analysis.

The OpenAI API key is stored in Supabase Edge Function Secrets.

Never expose API keys, passwords, access tokens or service-role keys in frontend code, logs or GitHub.

Maintain authentication and Row Level Security when modifying database or storage functionality.

## 7. Database Structure

The `public.meals` table contains:

| Column | Purpose |
|---|---|
| id | Unique meal identifier |
| user_id | Owner of the meal |
| photo_filename | Associated food photo |
| food_name | AI-generated food description |
| calories | Estimated calories |
| protein_g | Estimated protein in grams |
| notes | Additional AI analysis |
| created_at | When the meal was first saved |
| eaten_at | When the meal was recorded as eaten |

A unique constraint on `user_id` and `photo_filename` prevents duplicate meals.

The application uses `upsert()` to insert new meals or update existing ones.

Existing meals must remain associated with their original authenticated user.

## 8. Current Project Progress

### Completed and tested

- ESP32 camera image capture.
- Uploading photos to Supabase.
- User authentication.
- Persistent login sessions.
- Private photo retrieval using signed URLs.
- Mobile photo gallery.
- OpenAI food image analysis.
- Calorie and protein estimation.
- Permanent meal storage in PostgreSQL.
- Retrieval of previously saved analyses.
- Duplicate meal prevention.
- Daily calorie and protein totals.
- Introduction of the `eaten_at` database column.
- Filtering daily totals using `eaten_at`.

### Implemented but awaiting confirmation

- Daily food diary displaying meal names, calories, protein and eating times.

Verify the current repository and application behaviour before assuming all features are working.

## 9. Development Roadmap

The following features are planned. Implement them individually and discuss the approach with me before starting.

### Phase 1 — Core mobile application

- Test the daily food diary.
- Navigate between different dates.
- View historical meals and nutrition totals.
- Edit meal names and nutrition estimates.
- Delete meals.
- Manually change meal dates and times.
- Set personal calorie and protein goals.
- Display progress towards daily goals.
- Improve application layout and navigation.
- Add logout and password recovery functionality.
- Improve loading states and error handling.

### Phase 2 — Automation

- Automatically analyse newly uploaded food photos.
- Automatically save nutritional estimates.
- Avoid unnecessary repeated OpenAI API requests.
- Allow users to review and correct AI estimates.
- Improve portion-size estimation.
- Consider tracking carbohydrates, fats and other nutrients.

### Phase 3 — ESP32 improvements

- Record the actual photo capture timestamp.
- Use the capture timestamp as the default `eaten_at` value.
- Allow the user to manually correct the eating time.
- Improve battery efficiency using deep sleep.
- Improve Wi-Fi reliability.
- Support offline image storage and later uploads.
- Develop a portable or wearable enclosure.

### Phase 4 — Product improvements

- Weekly and monthly nutrition summaries.
- Historical nutrition charts.
- Improved AI accuracy.
- User onboarding.
- Improved security and scalability.
- Production-ready mobile application.

## 10. Known Limitations

Currently, `eaten_at` defaults to the time a meal is first saved in Supabase. This is not necessarily when the food was eaten.

In future, the ESP32 should record the actual photo capture timestamp, which should become the default eating time.

AI nutritional estimates are approximate and should be editable by the user.

Daily totals and diary queries currently use the device's local day boundaries.

The application may display an empty food diary when a database request fails. Improve error handling to distinguish errors from genuinely empty results.

Review the current layout as the number of meals increases to ensure the diary and photo gallery remain accessible.

## 11. Learning Documentation

After each meaningful development milestone, update `LEARNING.md`.

Preserve existing entries and append new sections rather than replacing previous documentation.

Each entry should include:

- What was implemented.
- Why it was implemented.
- Important technical concepts.
- Relevant functions and code examples.
- How the feature works.
- What I learned.
- Any limitations or future improvements.

Write explanations for someone developing their technical knowledge.

The objective is not simply to build a working application, but to understand how and why it works.

## 12. Running the Application

The repository is located at:

`C:\Projects\CalorieTracker`

To start the mobile application from the repository root:

```powershell
cd mobile
npx.cmd expo start --tunnel -c
```

Use `npm.cmd` and `npx.cmd` on Windows because PowerShell execution policies may block the corresponding `.ps1` scripts.

Do not use `npm.cmd expo start`, as Expo is executed through `npx`.

## 13. Session Workflow

At the beginning of each development session:

1. Read `AGENTS.md`.
2. Review `LEARNING.md`.
3. Inspect the current codebase and Git status.
4. Identify the current development milestone.
5. Explain the proposed next step.

During development:

1. Make focused code changes.
2. Preserve existing functionality.
3. Run relevant checks.
4. Explain the changes.
5. Give me clear testing instructions.

At the end of each milestone:

1. Summarise what was achieved.
2. Update `LEARNING.md`.
3. Suggest a concise Git commit message.
4. Wait for my confirmation before proceeding.