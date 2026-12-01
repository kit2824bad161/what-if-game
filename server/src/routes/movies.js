import { Router } from 'express';
import { Movie } from '../models/Movie.js';
import { externalMovieService } from '../services/retrieval/externalMovieService.js';

const router = Router();

/**
 * POST /api/movies/resolve
 * Dynamically resolves a movie title: reuses existing Supabase lore or retrieves from external sources,
 * verifies movie identity, structures canon lore, indexes semantic vectors, and returns verified movie.
 */
router.post('/resolve', async (req, res, next) => {
  try {
    const { title, year, language } = req.body;
    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Valid movie title is required.' });
    }

    const result = await externalMovieService.resolveAndIngestMovie(title.trim(), { year, language });
    if (!result.success) {
      return res.status(404).json({
        success: false,
        message: result.message,
        reason: result.reason,
      });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.all('/resolve', (req, res) => {
  res.setHeader('Allow', 'POST, OPTIONS');
  return res.status(405).json({
    success: false,
    message: `Method ${req.method} not allowed on /api/movies/resolve. Use POST with JSON body { "title": "..." }.`,
  });
});

/**
 * GET /api/movies
 * Query params: language, search, genre, page, limit
 */
router.get('/', async (req, res, next) => {
  try {
    const { language, search, genre, page = 1, limit = 24 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 24);

    const { data: movies, total } = await Movie.findAll({
      language,
      genre,
      search,
      page: pageNum,
      limit: limitNum,
      excludePlotSummary: true,
    });

    res.json({
      success: true,
      data: movies,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/movies/featured
 */
router.get('/featured', async (req, res, next) => {
  try {
    const featured = await Movie.findFeatured(6);
    res.json({ success: true, data: featured });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/movies/:movieId
 */
router.get('/:movieId', async (req, res, next) => {
  try {
    const movie = await Movie.findByMovieId(req.params.movieId);
    if (!movie) {
      return res.status(404).json({ success: false, message: `Movie with id "${req.params.movieId}" not found.` });
    }
    res.json({ success: true, data: movie });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/movies/:movieId/canon
 * Detailed canon view (characters, events, rules, sources)
 */
router.get('/:movieId/canon', async (req, res, next) => {
  try {
    const movie = await Movie.findByMovieId(req.params.movieId);

    if (!movie) {
      return res.status(404).json({ success: false, message: `Movie "${req.params.movieId}" not found.` });
    }

    res.json({
      success: true,
      data: {
        movieInfo: {
          title: movie.title,
          originalTitle: movie.originalTitle,
          releaseYear: movie.releaseYear,
          languageLabel: movie.languageLabel,
          director: movie.director,
          dataStatus: movie.dataStatus,
        },
        characters: movie.characters,
        canonEvents: movie.canonEvents,
        worldRules: movie.worldRules,
        sourceAttribution: movie.sourceAttribution,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
