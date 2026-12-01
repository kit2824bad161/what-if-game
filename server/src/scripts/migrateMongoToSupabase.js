/**
 * Optional Migration Script: Local MongoDB -> Supabase PostgreSQL
 *
 * Migrates movies, movie_chunks, story_timelines, ingestion_jobs, game_rooms, and match_results
 * from an existing MongoDB database (default: mongodb://127.0.0.1:27017/whatif_movies)
 * into your configured Supabase PostgreSQL database.
 *
 * Usage:
 *   1. Ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in server/.env
 *   2. Ensure supabase/schema.sql has been executed in Supabase SQL Editor
 *   3. Install temporary MongoDB driver if not present:
 *        npm --prefix server install --no-save mongodb
 *   4. Run migration:
 *        npm --prefix server run migrate-mongo
 *      Or pass a custom Mongo URI:
 *        node src/scripts/migrateMongoToSupabase.js --mongo-uri="mongodb://127.0.0.1:27017/whatif_movies"
 */

import { connectDB, disconnectDB, requireSupabase } from '../config/db.js';
import { Movie } from '../models/Movie.js';
import { MovieChunk } from '../models/MovieChunk.js';
import { StoryTimeline } from '../models/StoryTimeline.js';
import { GameRoom } from '../models/GameRoom.js';
import { MatchResult } from '../models/MatchResult.js';
import { IngestionJob } from '../models/IngestionJob.js';

function getArgValue(prefix) {
  const arg = process.argv.find(a => a.startsWith(`${prefix}=`));
  return arg ? arg.slice(prefix.length + 1) : null;
}

async function migrate() {
  const mongoUri = getArgValue('--mongo-uri') || process.env.LEGACY_MONGODB_URI || 'mongodb://127.0.0.1:27017/whatif_movies';

  let MongoClient;
  try {
    ({ MongoClient } = await import('mongodb'));
  } catch {
    console.error('[Migrate] Missing optional "mongodb" package.');
    console.error('Run: npm --prefix server install --no-save mongodb');
    console.error('Then re-run: npm --prefix server run migrate-mongo');
    process.exit(1);
  }

  const supabaseClient = await connectDB();
  if (!supabaseClient) {
    console.error('[Migrate] Supabase is not configured or unreachable. Check server/.env.');
    process.exit(1);
  }

  const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5000 });
  try {
    await mongo.connect();
    const db = mongo.db();
    console.log(`[Migrate] Connected to source MongoDB: ${db.databaseName}`);

    // 1. Migrate Movies
    const movies = await db.collection('movies').find({}).toArray();
    console.log(`[Migrate] Migrating ${movies.length} movies...`);
    for (const m of movies) {
      await Movie.upsert(m);
    }

    // 2. Migrate Movie Chunks
    const chunks = await db.collection('moviechunks').find({}).toArray();
    console.log(`[Migrate] Migrating ${chunks.length} movie chunks...`);
    const chunksByMovie = new Map();
    for (const c of chunks) {
      if (!chunksByMovie.has(c.movieId)) chunksByMovie.set(c.movieId, []);
      chunksByMovie.get(c.movieId).push(c);
    }
    for (const [movieId, list] of chunksByMovie.entries()) {
      await MovieChunk.deleteByMovieId(movieId);
      await MovieChunk.insertMany(list);
    }

    // 3. Migrate Story Timelines
    const timelines = await db.collection('storytimelines').find({}).toArray();
    console.log(`[Migrate] Migrating ${timelines.length} saved timelines...`);
    for (const t of timelines) {
      const existing = await StoryTimeline.findByTimelineId(t.timelineId);
      if (!existing) {
        await StoryTimeline.create(t);
      }
    }

    // 4. Migrate Ingestion Jobs
    const jobs = await db.collection('ingestionjobs').find({}).toArray();
    console.log(`[Migrate] Migrating ${jobs.length} ingestion jobs...`);
    const supabase = requireSupabase();
    for (const j of jobs) {
      const { data: existing } = await supabase
        .from('ingestion_jobs')
        .select('job_id')
        .eq('job_id', j.jobId)
        .maybeSingle();
      if (!existing) {
        await IngestionJob.create(j);
      }
    }

    // 5. Migrate Game Rooms
    const rooms = await db.collection('gamerooms').find({}).toArray();
    console.log(`[Migrate] Migrating ${rooms.length} game rooms...`);
    for (const r of rooms) {
      await GameRoom.create(r);
    }

    // 6. Migrate Match Results
    const results = await db.collection('matchresults').find({}).toArray();
    console.log(`[Migrate] Migrating ${results.length} match results...`);
    for (const r of results) {
      await MatchResult.create(r);
    }

    console.log('[Migrate] MongoDB -> Supabase migration completed successfully!');
  } finally {
    await mongo.close();
    await disconnectDB();
  }
}

migrate().catch(err => {
  console.error('[Migrate] Migration failed:', err);
  process.exit(1);
});
