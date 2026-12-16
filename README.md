# Resumify AI

AI-powered professional resume builder, ATS optimizer, job discovery & matching workspace, AutoApply assistant, application tracker, interview coach, portfolio generator, and mobile-ready PWA — configured for individual developers on free-tier hosting.

## Free-Tier Architecture (No Company Registration or Billing Required)

- **Frontend & PWA**: React 19, Vite, Tailwind CSS, and `vite-plugin-pwa` (installable on desktop, Android Chrome, and iOS Safari).
- **Backend API**: Express server (`server.ts`) supporting both Node/Cloud Run (`npm run start`) and Vercel Serverless (`/api/[...route].ts`).
- **AI Engine**: Google Gemini API (`@google/genai`) via server-side routes (`/api/ai/*`) — works on the Google AI Studio free tier.
- **Database & Auth**: Firebase Auth + Cloud Firestore (Spark free tier).
- **Live Job Feeds**: Remotive, Arbeitnow, Himalayas, and Jobicy public JSON APIs work with zero API keys or billing accounts. (`Adzuna` is completely optional.)

## Local Development

```bash
npm install
cp .env.example .env
# Add your free GOOGLE_GENAI_API_KEY in .env
npm run dev
```

Open `http://localhost:3000`.

## Personal GitHub + Vercel Free Deployment

1. **Push to your personal GitHub repository**:
   - `.env*` files are gitignored (`!.env.example` stays committed as a template).
2. **Import into Vercel (Hobby / Free tier)**:
   - Framework Preset: **Vite** (configured automatically via `vercel.json`)
   - Build Command: `npx vite build`
   - Output Directory: `dist`
3. **Add Environment Variables in Vercel Project Settings**:
   - `GOOGLE_GENAI_API_KEY` *(required — get a free key from Google AI Studio)*
   - `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` *(optional — skip to use built-in free job feeds)*
   - `ANDROID_PACKAGE_NAME` / `ANDROID_SHA256_FINGERPRINTS` *(optional — only if wrapping an Android TWA later)*
4. **Firebase Authorized Domains**:
   - In Firebase Console → Authentication → Settings → **Authorized domains**, add your `*.vercel.app` domain so Google Sign-In works on your live deployment.
