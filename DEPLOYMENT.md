# WHAT IF — The Alternate Movie Universe
## Production Deployment Guide

This guide provides step-by-step instructions for deploying **WHAT IF — The Alternate Movie Universe** to production using **GitHub**, **Vercel** (for the React frontend), **Render / Railway** (for the persistent Node.js + Socket.IO backend), and **Supabase** (for PostgreSQL database storage).

---

## 1. System Architecture Overview

```
[ User Browser ]
       │
       ├─── HTTPS / Static Assets ────────► [ Vercel Edge CDN ]
       │                                     └── React 18 + Vite SPA (client/)
       │
       ├─── REST API Requests ────────────► [ Render / Persistent Backend ]
       │    (/api/movies, /api/rag, etc.)    └── Node.js + Express (server/)
       │                                            │
       └─── WebSockets (Socket.IO) ────────►        ├──► [ Supabase PostgreSQL ]
            (Real-time Multiplayer)                 │    (Canon lore, chunks, timelines)
                                                    │
                                                    └──► [ Groq Cloud API ]
                                                         (llama-3.3-70b-versatile)
```

> [!IMPORTANT]
> **Why Render / Railway for Backend?**
> The application features real-time 2-player multiplayer games (Movie Guess, Co-Op Story, Story Battle) that rely on **Socket.IO persistent WebSockets** and in-memory room synchronization. Serverless platforms like Vercel Serverless do not support persistent WebSockets. Deploying the backend to a persistent Node host (Render or Railway) allows both REST endpoints and real-time multiplayer to work 100%.

---

## 2. Step 1: Supabase Setup

1. **Create a Supabase Project**:
   - Log in to [Supabase](https://supabase.com/dashboard).
   - Create a new project and wait for PostgreSQL provisioning to finish.
2. **Apply Database Schema**:
   - Open **SQL Editor** -> **New Query** in your Supabase Dashboard.
   - Copy and run the contents of [`supabase/schema.sql`](file:///c:/Users/vinus/what-if%20game/supabase/schema.sql) to create the 7 tables (`movies`, `movie_chunks`, `story_timelines`, `game_rooms`, `game_rounds`, `match_results`, `ingestion_jobs`) and indexes.
3. **Copy Project Credentials**:
   - Go to **Project Settings** -> **API**.
   - Copy your **Project URL** (`SUPABASE_URL`) and **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`).

---

## 3. Step 2: Seed Canon Movie Lore into Supabase

Before players can explore universes or generate alternate timelines, the 13 curated movie universes and vector embeddings must be seeded:

### Option A: From Local Terminal (Recommended)
```bash
cd server
# Ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in server/.env
npm run seed
```

### Option B: Migrate Existing Local MongoDB Data (Optional)
If you previously stored custom movies or timelines in local MongoDB:
```bash
npm --prefix server install --no-save mongodb
npm --prefix server run migrate-mongo
```

### Option C: From the Web Admin Console (Post-Deployment)
1. Deploy the application.
2. Visit `https://<your-frontend>.vercel.app/admin`.
3. Enter your configured `ADMIN_SECRET_KEY`.
4. Click **Reseed Knowledge Base**.

---

## 4. Step 3: Backend Deployment (Render or Railway)

### Deploying on Render (Recommended for Multiplayer)
1. Log in to [Render.com](https://render.com) and click **New + -> Web Service**.
2. Connect your GitHub repository: `https://github.com/kit2824bad161/what-if-game`.
3. Configure settings:
   - **Name**: `what-if-movie-backend`
   - **Root Directory**: `server`
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: `Free`
4. Add **Environment Variables**:
   | Key | Value | Description |
   | :--- | :--- | :--- |
   | `NODE_ENV` | `production` | Production mode |
   | `PORT` | `10000` | Port assigned by Render |
   | `SUPABASE_URL` | `https://...supabase.co` | Your Supabase Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` | Your Supabase service_role secret key |
   | `GROQ_API_KEY` | `gsk_...` | Your Groq Cloud API key |
   | `GROQ_MODEL` | `llama-3.3-70b-versatile` | Recommended Groq LLM |
   | `CLIENT_URL` | `https://your-frontend.vercel.app` | Your Vercel frontend URL (for CORS) |
   | `ADMIN_SECRET_KEY`| `whatif_production_secret_2026` | Secret token for dev/admin console |
   | `EMBEDDING_PROVIDER` | `local` | Built-in semantic vectorizer |
5. Click **Create Web Service**. Note your backend URL (e.g., `https://what-if-movie-backend.onrender.com`).

---

## 5. Step 4: Frontend Deployment (Vercel)

1. Log in to [Vercel](https://vercel.com) and click **Add New... -> Project**.
2. Select your repository: `what-if-game`.
3. Configure project settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `client`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add **Environment Variables**:
   | Key | Value | Description |
   | :--- | :--- | :--- |
   | `VITE_API_URL` | `https://what-if-movie-backend.onrender.com/api` | Full URL to backend REST API |
   | `VITE_SOCKET_URL` | `https://what-if-movie-backend.onrender.com` | Base URL for Socket.IO multiplayer |
5. Click **Deploy**. Vercel will build and assign your production domain.
6. Once deployed, update the `CLIENT_URL` variable in your Render backend settings to match your exact Vercel URL.

---

## 6. Alternative: Deploying Backend on Vercel Serverless

If you prefer deploying the backend on Vercel alongside the frontend:
1. In Vercel, create a second project from the same repository.
2. Set **Root Directory** to `server`.
3. Add backend environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `CLIENT_URL`, etc.).
4. The backend includes [`server/vercel.json`](file:///c:/Users/vinus/what-if%20game/server/vercel.json) and [`server/api/index.js`](file:///c:/Users/vinus/what-if%20game/server/api/index.js) for serverless execution.
5. In your **frontend** Vercel project (`client/`), set `VITE_API_URL=https://<your-backend-project>.vercel.app/api` and **Redeploy** (Vite bakes `VITE_*` variables at build time; without `VITE_API_URL`, requests fall back to `/api` on the static frontend domain and `POST` endpoints like `/api/movies/resolve` will fail with `405 Method Not Allowed`).
6. **Limitation**: All REST API routes (`/api/movies`, `/api/movies/resolve`, `/api/health`, `/api/rag`, `/api/timelines`) will work, but **Socket.IO multiplayer requires a persistent server** and will not establish WebSocket connections on Vercel Serverless.

---

## 7. Post-Deployment Verification Checklist

1. **Health Probe**:
   Visit `https://<your-backend-domain>/api/health`.
   Verify JSON response:
   ```json
   {
     "status": "healthy",
     "environment": "production",
     "database": {
       "status": "connected",
       "isConnected": true,
       "name": "postgres"
     }
   }
   ```
2. **Movie Library**:
   Visit `https://<your-frontend-domain>/movies`.
   Verify all 12 movie cards display with images and canon tags.
3. **AI Timeline Generation**:
   Visit `https://<your-frontend-domain>/creator`.
   Select a movie, submit a What-If question (e.g. *"What if Amar arrested Vikram at the clinic?"*), and verify that Groq generates alternate narrative branches with reality checks.
4. **Multiplayer Arena**:
   Visit `https://<your-frontend-domain>/lobby`.
   Click **Create Room**, verify a 6-character room code is generated, and confirm Player 2 can join from another tab or device.

