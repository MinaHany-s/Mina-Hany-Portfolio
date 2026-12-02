# Mina Hany — Portfolio

A bilingual React and Vite portfolio featuring Mina’s projects, technology stack, ECPC experience, and contact links. The original portrait uses the interactive mosaic effect, and the five ECPC photos remain available in an accessible gallery.

## Run locally

```sh
npm install
npm run dev
```

Build with `npm run build` and preview with `npm run preview`.

## Edit content

- `src/data/content.js` contains profile links, project information, technologies, and ECPC photo paths.
- `src/data/translations.js` contains English and Arabic copy and page metadata.
- Project screenshots and the original portrait are in `public/assets`.
- The ECPC gallery uses the original photos in `public/assets/ECPCpics`.

The language preference is stored in local storage. Arabic switches the document to RTL and uses IBM Plex Sans Arabic.

## Design and interaction

Responsive layout, colors, and motion styles live in `src/style.css`. The portrait mosaic is implemented in `src/components/HeroPortrait.jsx`; the ECPC gallery supports keyboard navigation and Escape-to-close.

## Ask Mina AI

The assistant uses the `/api/chat` Vercel function and Google's official `@google/genai` SDK. Its verified portfolio knowledge and instructions live in `api/assistantKnowledge.js`; they are only used by the server, not imported by the browser app. The API accepts at most six recent messages, caps request size, and returns safe provider error categories without exposing credentials or upstream details.

Set these server-only environment variables in Vercel project settings or a local `.env.local` file. Vercel must use Node.js 22 or newer; redeploy after changing project environment variables.

- `GEMINI_API_KEY` (required; create one in [Google AI Studio](https://aistudio.google.com/apikey))
- `GEMINI_MODEL` (optional; defaults to `gemini-3.5-flash-lite`)

Google currently marks `gemini-2.5-flash` deprecated and routes it to `gemini-3.5-flash-lite`; the latter is documented as available on the free tier. The model can be overridden with `GEMINI_MODEL`. Never prefix the API key with `VITE_` or commit a local environment file.

The API limits each IP to 10 requests per 15 minutes using an in-memory limiter. Limits are per server instance and are not globally shared across Vercel instances, so a visitor may have separate limits on different instances. The same limiter runs during local development.

For local development, copy `.env.example` to `.env.local`, add your Gemini API key, then run `npm run dev`. Run API tests with `npm test` and create a production build with `npm run build`.
