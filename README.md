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

The assistant uses a Vercel serverless function at `/api/chat` and the OpenAI Responses API with `gpt-5.4-mini`. Its portfolio knowledge and model instructions live in `api/assistantKnowledge.js`; they are not imported by the browser app. The chat sends at most six recent messages, caps request size, does not store Responses API requests, and returns generic errors instead of upstream details.

Configure these server-only environment variables in the Vercel project settings:

- `OPENAI_API_KEY`

The API limits each IP to 10 requests per 15 minutes using an in-memory limiter. Limits are per server instance and are not globally shared across Vercel instances, so a visitor may have separate limits on different instances. The same limiter runs during local development. Copy `.env.example` to `.env.local` and add your OpenAI key. Never prefix this secret with `VITE_` or commit a local environment file.

Run the API unit tests with `node --test api/chat.test.js`.
