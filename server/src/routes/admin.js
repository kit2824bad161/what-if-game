import { Router } from 'express';
import { Movie } from '../models/Movie.js';
import { MovieChunk } from '../models/MovieChunk.js';
import { IngestionJob } from '../models/IngestionJob.js';
import { config, getIntegrationStatus } from '../config/env.js';
import { ragService } from '../services/rag/ragService.js';
import { ingestionPipeline } from '../services/ingestion/ingestionPipeline.js';
import { seedMovies } from '../data/seedMovies.js';
import { releaseStatusService } from '../services/release/releaseStatusService.js';

const router = Router();

// Admin auth middleware
const verifyAdmin = (req, res, next) => {
  const authHeader = req.headers['x-admin-key'] || req.query.adminKey;
  if (!authHeader || authHeader !== config.admin.secretKey) {
    return res.status(401).json({
      error: true,
      message: 'Unauthorized: Valid x-admin-key header required to access developer console.',
    });
  }
  next();
};

/**
 * GET /api/admin/status
 * High-level knowledge base and system diagnostics
 */
router.get('/status', verifyAdmin, async (req, res, next) => {
  try {
    const [movieCount, chunkCount, jobCount, verifiedMovies, chunksByType] = await Promise.all([
      Movie.count(),
      MovieChunk.countAll(),
      IngestionJob.countAll(),
      Movie.count({ dataStatus: 'verified' }),
      MovieChunk.countBySectionType(),
    ]);

    res.json({
      success: true,
      diagnostics: {
        movieCount,
        verifiedMovies,
        chunkCount,
        jobCount,
        chunksByType,
        integrations: getIntegrationStatus(),
        embeddingDimensions: 128,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/jobs
 */
router.get('/jobs', verifyAdmin, async (req, res, next) => {
  try {
    const jobs = await IngestionJob.findRecent(30);
    res.json({ success: true, data: jobs });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/chunks/:movieId
 * Inspect chunks and vector data for a specific movie
 */
router.get('/chunks/:movieId', verifyAdmin, async (req, res, next) => {
  try {
    const chunks = await MovieChunk.findByMovieId(req.params.movieId);

    res.json({
      success: true,
      movieId: req.params.movieId,
      chunkCount: chunks.length,
      chunks: chunks.map(c => ({
        id: c.id,
        chunkIndex: c.chunkIndex,
        sectionType: c.sectionType,
        text: c.chunkText,
        metadata: c.metadata,
        attribution: c.sourceAttribution,
        embeddingSample: c.embedding?.slice(0, 5) || [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/test-retrieval
 * Benchmark test for RAG search
 */
router.post('/test-retrieval', verifyAdmin, async (req, res, next) => {
  try {
    const { movieId = 'vikram-2022', query = 'Amar discovers Vikram is alive' } = req.body;
    const result = await ragService.retrieveContext({ movieId, query, topK: 5 });

    res.json({
      success: true,
      testQuery: query,
      movieId,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/reseed
 * Re-seed movies from curated seed library
 */
router.post('/reseed', verifyAdmin, async (req, res, next) => {
  try {
    const results = await ingestionPipeline.seedAllMovies(seedMovies);
    res.json({ success: true, results });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/refresh-release-status
 * Refresh and audit release status and storyline availability for all stored movies
 */
router.post('/refresh-release-status', verifyAdmin, async (req, res, next) => {
  try {
    const { movieId } = req.body || {};
    const movies = movieId
      ? [await Movie.findByMovieId(movieId)].filter(Boolean)
      : await Movie.findAllFull();
    const updates = [];

    for (const movie of movies) {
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

      updates.push({
        movieId: updated.movieId,
        title: updated.title,
        releaseYear: updated.releaseYear,
        releaseStatus: updated.releaseStatus,
        isReleased: updated.isReleased,
        ottPlatform: updated.ottPlatform || null,
        storylineAvailable: updated.storylineAvailable,
        plotChunksAvailable: updated.plotChunksAvailable,
      });
    }

    res.json({
      success: true,
      count: updates.length,
      updates,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
