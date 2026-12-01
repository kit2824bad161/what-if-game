import { connectDB, disconnectDB } from '../config/db.js';
import { Movie } from '../models/Movie.js';
import { MovieChunk } from '../models/MovieChunk.js';
import { releaseStatusService } from '../services/release/releaseStatusService.js';

async function refreshReleaseStatus() {
  console.log('[Audit & Refresh] Starting movie release status audit...');

  const client = await connectDB();
  if (!client) {
    console.error('[Audit & Refresh] Failed to connect to Supabase.');
    process.exit(1);
  }

  const movies = await Movie.findAllFull();
  console.log(`[Audit & Refresh] Found ${movies.length} movies in database.`);

  const auditResults = [];

  for (const movie of movies) {
    const priorStatus = movie.releaseStatus;
    const priorIsReleased = movie.isReleased;
    const statusInfo = releaseStatusService.getReleaseStatus(movie);
    const chunkCount = await MovieChunk.countByMovieId(movie.movieId);

    const updated = await Movie.updateByMovieId(movie.movieId, {
      releaseStatus: statusInfo.releaseStatus,
      isReleased: statusInfo.isReleased,
      ottPlatform: statusInfo.ottPlatform || movie.ottPlatform,
      ottReleaseDate: statusInfo.ottReleaseDate || movie.ottReleaseDate,
      storylineAvailable: Boolean(movie.plotSummary && movie.plotSummary.length > 50),
      canonDataVerified: movie.dataStatus === 'verified',
      plotChunksAvailable: chunkCount > 0,
    });

    auditResults.push({
      movieId: updated.movieId,
      title: updated.title,
      year: updated.releaseYear,
      priorStatus: priorStatus || 'unknown',
      newStatus: updated.releaseStatus,
      isReleased: updated.isReleased,
      ottPlatform: updated.ottPlatform || 'N/A',
      storylineAvailable: updated.storylineAvailable,
      chunks: chunkCount,
      changed: priorStatus !== updated.releaseStatus || priorIsReleased !== updated.isReleased,
    });
  }

  console.log('\n--- AUDIT & REFRESH REPORT ---');
  auditResults.forEach(r => {
    const changeTag = r.changed ? '[UPDATED]' : '[VERIFIED]';
    console.log(`${changeTag} ${r.title} (${r.year}): ${r.priorStatus} -> ${r.newStatus} | isReleased: ${r.isReleased} | OTT: ${r.ottPlatform} | chunks: ${r.chunks}`);
  });
  console.log('------------------------------\n');

  console.log(`[Audit & Refresh] Successfully audited ${auditResults.length} records.`);
  await disconnectDB();
  process.exit(0);
}

refreshReleaseStatus().catch(err => {
  console.error('[Audit & Refresh] Error during refresh:', err);
  process.exit(1);
});
