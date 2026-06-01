# Katiba App 🇰🇪
### Kenya Constitution 2010 — Civic Education Platform

A full-stack web app that makes the Kenya Constitution accessible to every citizen. AI-powered Q&A, daily constitutional facts, FAQ, and a full constitution browser — all with precise article references.

---

## Quick start (5 minutes)

```bash
# 1. Install dependencies
npm install

# 2. Add an AI API key for the Ask tab (Gemini or Claude)
cp .env.local.example .env.local
# Edit .env.local — set GEMINI_API_KEY (aistudio.google.com/apikey) or ANTHROPIC_API_KEY

# 3. Start the app
npm run dev

# 4. Open http://localhost:3000
```

The app works immediately with hardcoded constitution data — **no database needed to get started**.

---

## Features

| Feature | Description |
|---|---|
| **Home** | Daily constitutional fact with article reference |
| **Ask** | AI Q&A grounded in the exact constitutional text |
| **FAQ** | 12 pre-answered common questions with article refs |
| **Browse** | Full constitution browser — all chapters and articles |
| **Search** | Full-text search across all articles |
| **Article modal** | Read full article text with link to Kenya Law |

Every answer, fact, and FAQ references the exact article it comes from. Users can tap any reference to read the full constitutional text.

---

## Environment variables

Edit `.env.local`:

```env
# AI Q&A (Ask tab) — Gemini (recommended) or Claude
GEMINI_API_KEY=your_key_from_aistudio.google.com
AI_PROVIDER=gemini
# Or: ANTHROPIC_API_KEY=sk-ant-...

# Optional: Postgres database for persistent storage + amendment tracking
DATABASE_URL=postgresql://user:password@localhost:5432/katiba

# Optional: Laws.Africa API token for live syncing (register at laws.africa)
LAWS_AFRICA_TOKEN=

# Optional: webhook URL for amendment notifications
AMENDMENT_WEBHOOK_URL=https://your-app.com/webhooks/amendment
```

---

## Database setup (optional)

The app works without a database using hardcoded data. To enable full persistent storage and amendment tracking:

```bash
# 1. Create a Postgres database
createdb katiba

# 2. Set DATABASE_URL in .env.local

# 3. Run the setup script
npm run setup-db
```

Once a database is connected, the app automatically uses it instead of the hardcoded data.

---

## Adding Laws.Africa live sync

When you have a Laws.Africa API token:

1. Add it to `.env.local`: `LAWS_AFRICA_TOKEN=your_token`
2. Run the initial seed: `node scripts/amendment-checker.js --now`
3. Schedule daily checks: `node scripts/amendment-checker.js` (set up as a cron job or background process)

The amendment checker will:
- Fetch the latest expression date from Laws.Africa daily
- Compare content hashes for every article
- Record any changes in `amendment_history`
- Fire your webhook URL if configured

---

## API routes

| Route | Method | Description |
|---|---|---|
| `/api/constitution/chapters` | GET | All chapters with article counts |
| `/api/constitution/chapters/:num` | GET | Articles in a chapter |
| `/api/constitution/articles/:num` | GET | Single article + amendment history |
| `/api/constitution/search?q=...` | GET | Full-text search |
| `/api/constitution/ask` | POST | AI Q&A (`{ question }`) |
| `/api/constitution/amendments` | GET | Recent amendments |
| `/api/constitution/info` | GET | Version and cache info |

---

## Tech stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS + CSS custom properties
- **Database**: Postgres (via `pg`) — optional
- **AI**: Anthropic Claude (claude-sonnet-4)
- **Icons**: Tabler Icons
- **Fonts**: Playfair Display + DM Sans (Google Fonts)

---

## Project structure

```
katiba-app/
├── app/
│   ├── api/constitution/   ← All API routes
│   ├── globals.css         ← Global styles and design tokens
│   ├── layout.tsx          ← Root layout with metadata
│   └── page.tsx            ← Server component (loads initial data)
├── components/
│   └── KatibaApp.tsx       ← Main client-side UI
├── lib/
│   ├── constitution-data.ts  ← Hardcoded constitution + daily facts + FAQs
│   ├── constitution-service.ts ← DB-first service with hardcoded fallback
│   └── db.ts               ← Postgres connection pool
├── scripts/
│   └── setup-db.js         ← Database schema setup
└── .env.local              ← Environment variables
```

---

## Deployment

### Vercel (recommended)

`.env.local` is **not** uploaded to Vercel. Copy your keys into the dashboard:

1. Vercel → your project → **Settings** → **Environment Variables**
2. Add at least `GEMINI_API_KEY` (from [Google AI Studio](https://aistudio.google.com/apikey)) — keys usually start with `AIza`
3. Optional: `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-2.0-flash-lite`, `ASK_RETRIEVAL=keyword` (safer on Hobby timeouts)
4. Check **Production** (and Preview if you want Ask on preview URLs)
5. **Deployments** → ⋮ on latest → **Redeploy** (required after changing env vars)

Verify after deploy: open `https://your-app.vercel.app/api/constitution/status` — `ask.configured` should be `true`.

```bash
npx vercel deploy
```

### Railway
```bash
# Push to GitHub, then connect repo to Railway
# Railway auto-detects Next.js and provisions a Postgres database
```

### Docker
```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm install && npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

---

## Roadmap

- [ ] Quiz mode — test constitutional knowledge
- [ ] Swahili language toggle
- [ ] WhatsApp share button for daily facts
- [ ] Push notifications for amendments
- [ ] Offline support (PWA)
- [ ] Full Laws.Africa sync (all ~260 articles)
- [ ] User bookmarks

---

## Data sources

- Constitution text: [Kenya Law (kenyalaw.org)](https://new.kenyalaw.org) — public domain
- Live sync: [Laws.Africa Content API](https://laws.africa)
- AI: [Anthropic Claude](https://anthropic.com)

---

*Built with ❤️ for civic education in Kenya*
