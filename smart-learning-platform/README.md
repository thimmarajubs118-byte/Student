# LearnMate AI — Smart Learning Platform

A Vercel-ready React + Vite learning application with Supabase authentication/database and a server-side AI generation endpoint.

## Features
- Student sign-up and sign-in with Supabase Auth
- Student dashboard and activity overview
- AI-generated study notes
- AI-generated practice questions and answers
- AI-assisted answer evaluation
- Saved materials / question bank
- Browser text-to-speech for generated notes
- Topic-based educational video search
- Admin role visibility
- Supabase SQL schema with Row Level Security

## Important setup note
The ZIP contains the complete application source and integration points. It cannot connect to your accounts until you add your own Supabase and AI provider credentials. Never put an AI secret key or Supabase service-role key in frontend variables.

## 1. Install
Install Node.js 20 or newer. Extract the ZIP, open the `smart-learning-platform` folder in VS Code, then run:

```bash
npm install
```

## 2. Configure Supabase
1. Create a project at https://supabase.com.
2. Open **SQL Editor** in the Supabase dashboard.
3. Paste and run `supabase/schema.sql`.
4. Open **Project Settings > API** and copy the Project URL and publishable (or legacy anon) key.
5. Create `.env.local` in the project root using `.env.example` as a guide:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
OPENAI_API_KEY=YOUR_AI_PROVIDER_API_KEY
OPENAI_MODEL=gpt-4o-mini
```

The API route reads `OPENAI_API_KEY` on the server. `VITE_` variables are public in the browser; only use the Supabase publishable/anon key there.

## 3. Run locally
```bash
npm run dev
```
Open the local URL shown by Vite (usually http://localhost:5173).

## 4. Deploy to Vercel
1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New > Project** and import the repository.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. Add these Environment Variables in Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `OPENAI_API_KEY`
   - `OPENAI_MODEL` (optional)
5. Deploy. Redeploy after changing environment variables.

## 5. Create an admin account
1. Sign up normally in the application.
2. In Supabase > Authentication > Users, copy your user's UUID.
3. Run this in SQL Editor, replacing the UUID:

```sql
update public.profiles
set role = 'admin'
where id = 'YOUR_AUTH_USER_UUID';
```
4. Sign out and sign in again so the app reloads your profile role.

## Notes and limitations
- AI generation requires a valid server-side `OPENAI_API_KEY` with API access and billing configured with the provider.
- The AI endpoint currently uses the OpenAI Chat Completions API. If you use another provider, adapt `api/generate.js`.
- Audio uses the browser's built-in SpeechSynthesis; available voices depend on the browser/device.
- Video Learning opens a YouTube search for the selected topic; it does not claim to verify video accuracy.
- Notes can be downloaded as Markdown (`.md`) and opened in a document editor. PDF export can be added later.
- Admin view is a basic role-gated starter dashboard, not a full college administration suite.
- Assessment evaluation is AI-assisted and should be treated as feedback, not an official examination grade.
- This is a deployable starter project. Configure credentials and test authentication, database policies and AI usage before real student use.

## Project structure
```text
smart-learning-platform/
├── api/
│   └── generate.js
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   ├── styles.css
│   └── supabase.js
├── supabase/
│   └── schema.sql
├── .env.example
├── index.html
├── package.json
├── vercel.json
└── README.md
```
