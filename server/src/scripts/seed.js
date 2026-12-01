import { connectDB, disconnectDB } from '../config/db.js';
import { seedMovies } from '../data/seedMovies.js';
import { ingestionPipeline } from '../services/ingestion/ingestionPipeline.js';

async function runSeed() {
  console.log('[Seed] Starting WHAT IF Supabase movie database seeding...');
  const client = await connectDB();
  if (!client) {
    console.error('[Seed] Failed to connect to Supabase. Verify SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and that supabase/schema.sql has been executed.');
    process.exit(1);
  }

  console.log(`[Seed] Processing ${seedMovies.length} curated movie universes...`);
  const results = await ingestionPipeline.seedAllMovies(seedMovies);

  console.log('\n--- SEEDING RESULTS ---');
  results.forEach(r => {
    console.log(`[${r.status.toUpperCase()}] ${r.title} (${r.movieId}) -> ${r.chunks || 0} chunks`);
  });
  console.log('-----------------------\n');

  console.log('[Seed] Seeding completed successfully!');
  await disconnectDB();
  process.exit(0);
}

runSeed().catch(err => {
  console.error('[Seed] Seeding failed with error:', err);
  process.exit(1);
});
