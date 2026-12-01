-- =============================================================================
-- WHAT IF — The Alternate Movie Universe
-- Supabase PostgreSQL Schema
-- Run this script in your Supabase Dashboard -> SQL Editor -> New Query
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Auto-update trigger for updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. MOVIES TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.movies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id text UNIQUE NOT NULL,
  tmdb_id integer,
  title text NOT NULL,
  original_title text NOT NULL DEFAULT '',
  aliases text[] NOT NULL DEFAULT '{}',
  release_year integer NOT NULL,
  language text NOT NULL,
  language_label text NOT NULL DEFAULT 'Tamil',
  genres text[] NOT NULL DEFAULT '{}',
  director text NOT NULL DEFAULT '',
  overview text NOT NULL,
  plot_summary text NOT NULL,
  poster_url text NOT NULL DEFAULT '',
  backdrop_url text NOT NULL DEFAULT '',
  characters jsonb NOT NULL DEFAULT '[]'::jsonb,
  canon_events jsonb NOT NULL DEFAULT '[]'::jsonb,
  world_rules text[] NOT NULL DEFAULT '{}',
  is_released boolean NOT NULL DEFAULT true,
  release_status text NOT NULL DEFAULT 'released'
    CHECK (release_status IN ('released', 'unreleased', 'upcoming', 'unknown')),
  release_date text NOT NULL DEFAULT '',
  ott_platform text NOT NULL DEFAULT '',
  ott_release_date text NOT NULL DEFAULT '',
  storyline_available boolean NOT NULL DEFAULT true,
  canon_data_verified boolean NOT NULL DEFAULT true,
  plot_chunks_available boolean NOT NULL DEFAULT true,
  data_status text NOT NULL DEFAULT 'verified'
    CHECK (data_status IN ('verified', 'partial', 'pending')),
  chunk_count integer NOT NULL DEFAULT 0,
  source_attribution jsonb NOT NULL DEFAULT '{"sources": []}'::jsonb,
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movies_movie_id ON public.movies (movie_id);
CREATE INDEX IF NOT EXISTS idx_movies_title ON public.movies (title);
CREATE INDEX IF NOT EXISTS idx_movies_language ON public.movies (language);
CREATE INDEX IF NOT EXISTS idx_movies_is_featured ON public.movies (is_featured, release_year DESC);
CREATE INDEX IF NOT EXISTS idx_movies_genres ON public.movies USING GIN (genres);
CREATE INDEX IF NOT EXISTS idx_movies_aliases ON public.movies USING GIN (aliases);

DROP TRIGGER IF EXISTS trg_movies_updated_at ON public.movies;
CREATE TRIGGER trg_movies_updated_at
  BEFORE UPDATE ON public.movies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 2. MOVIE CHUNKS TABLE (RAG Semantic Chunks + 128-dim Embeddings)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.movie_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id text NOT NULL REFERENCES public.movies (movie_id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  section_type text NOT NULL
    CHECK (section_type IN ('plot', 'character', 'world_rule', 'turning_point')),
  chunk_text text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{"characters": [], "events": [], "importance": "high"}'::jsonb,
  source_attribution jsonb NOT NULL DEFAULT '{"source": "Curated Movie Canon & Verified Script Knowledge Base", "license": "Educational / Interactive RAG Analysis"}'::jsonb,
  embedding double precision[] NOT NULL DEFAULT '{}',
  embedding_model text NOT NULL DEFAULT 'whatif-semantic-v1',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movie_chunks_movie_id ON public.movie_chunks (movie_id);
CREATE INDEX IF NOT EXISTS idx_movie_chunks_section_type ON public.movie_chunks (section_type);
CREATE INDEX IF NOT EXISTS idx_movie_chunks_movie_section ON public.movie_chunks (movie_id, section_type);

DROP TRIGGER IF EXISTS trg_movie_chunks_updated_at ON public.movie_chunks;
CREATE TRIGGER trg_movie_chunks_updated_at
  BEFORE UPDATE ON public.movie_chunks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 3. STORY TIMELINES TABLE (Saved Solo & Co-op Alternate Universes)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.story_timelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeline_id text UNIQUE NOT NULL,
  guest_id text NOT NULL,
  movie_id text NOT NULL,
  movie_title text NOT NULL,
  poster_url text NOT NULL DEFAULT '',
  custom_title text NOT NULL DEFAULT 'Untitled Alternate Universe',
  initial_scenario text NOT NULL,
  initial_branches jsonb NOT NULL DEFAULT '[]'::jsonb,
  active_branch_id text NOT NULL DEFAULT '',
  turns jsonb NOT NULL DEFAULT '[]'::jsonb,
  current_summary text NOT NULL DEFAULT '',
  is_saved boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'solo' CHECK (mode IN ('solo', 'coop')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_story_timelines_timeline_id ON public.story_timelines (timeline_id);
CREATE INDEX IF NOT EXISTS idx_story_timelines_guest_saved ON public.story_timelines (guest_id, is_saved);
CREATE INDEX IF NOT EXISTS idx_story_timelines_movie_id ON public.story_timelines (movie_id);

DROP TRIGGER IF EXISTS trg_story_timelines_updated_at ON public.story_timelines;
CREATE TRIGGER trg_story_timelines_updated_at
  BEFORE UPDATE ON public.story_timelines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 4. GAME ROOMS TABLE (Multiplayer Room Records)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.game_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  mode text NOT NULL CHECK (mode IN ('movieGuess', 'mysteryMovie', 'coOpStory', 'storyBattle')),
  status text NOT NULL DEFAULT 'lobby'
    CHECK (status IN ('lobby', 'playing', 'in_progress', 'round_complete', 'game_over')),
  host_id text NOT NULL,
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  max_players integer NOT NULL DEFAULT 2,
  current_round_number integer NOT NULL DEFAULT 1,
  total_rounds integer NOT NULL DEFAULT 3,
  selected_movie_id text NOT NULL DEFAULT '',
  room_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_active timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_rooms_room_code ON public.game_rooms (room_code);
CREATE INDEX IF NOT EXISTS idx_game_rooms_status ON public.game_rooms (status);

DROP TRIGGER IF EXISTS trg_game_rooms_updated_at ON public.game_rooms;
CREATE TRIGGER trg_game_rooms_updated_at
  BEFORE UPDATE ON public.game_rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 5. GAME ROUNDS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.game_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL,
  round_number integer NOT NULL,
  mode text NOT NULL,
  public_scenario text NOT NULL DEFAULT '',
  private_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  submissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_judge_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_revealed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_rounds_room_code ON public.game_rounds (room_code);

DROP TRIGGER IF EXISTS trg_game_rounds_updated_at ON public.game_rounds;
CREATE TRIGGER trg_game_rounds_updated_at
  BEFORE UPDATE ON public.game_rounds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 6. MATCH RESULTS TABLE (Story Battle Scoreboards)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL,
  mode text NOT NULL,
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  winner_id text NOT NULL DEFAULT '',
  winner_name text NOT NULL DEFAULT '',
  is_draw boolean NOT NULL DEFAULT false,
  round_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_match_results_room_code ON public.match_results (room_code);

DROP TRIGGER IF EXISTS trg_match_results_updated_at ON public.match_results;
CREATE TRIGGER trg_match_results_updated_at
  BEFORE UPDATE ON public.match_results
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 7. INGESTION JOBS TABLE (Pipeline Audit Logs)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.ingestion_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id text UNIQUE NOT NULL,
  movie_id text NOT NULL,
  movie_title text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  stage text NOT NULL DEFAULT 'metadata_fetch'
    CHECK (stage IN ('metadata_fetch', 'plot_extraction', 'chunking', 'embedding_generation', 'indexing', 'completed', 'error')),
  chunks_created integer NOT NULL DEFAULT 0,
  error_logs jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{"source": "TMDB & Curated Movie Knowledge Base", "embeddingModel": "whatif-semantic-v1", "durationMs": 0}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_job_id ON public.ingestion_jobs (job_id);
CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_movie_id ON public.ingestion_jobs (movie_id);
CREATE INDEX IF NOT EXISTS idx_ingestion_jobs_status ON public.ingestion_jobs (status);

DROP TRIGGER IF EXISTS trg_ingestion_jobs_updated_at ON public.ingestion_jobs;
CREATE TRIGGER trg_ingestion_jobs_updated_at
  BEFORE UPDATE ON public.ingestion_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) & ROLE PERMISSIONS
-- Backend Express server uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS,
-- and explicitly requires PostgreSQL privileges on the public schema & tables.
-- =============================================================================
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_timelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_jobs ENABLE ROW LEVEL SECURITY;
