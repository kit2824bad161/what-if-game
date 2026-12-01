import { Movie } from '../models/Movie.js';
import { MovieChunk } from '../models/MovieChunk.js';
import { isCorrectGuess } from './fuzzyMatch.js';
import { connectDB, isDbConnected } from '../config/db.js';
import { releaseStatusService } from '../services/release/releaseStatusService.js';
import { seedMovies } from '../data/seedMovies.js';

/**
 * Normalizes movie titles for comparison
 */
function cleanTitle(str) {
  return (str || '')
    .toLowerCase()
    .replace(/^(the|a|an)\s+/i, '')
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

let lastDbConnectAttempt = 0;

/**
 * Find movie by exact ID, title, alias, or fuzzy match.
 * Returns { success: true, movie } or { success: false, message, supportedMovies }
 */
export async function findMovieByTitleOrId(input) {
  if (!isDbConnected() && Date.now() - lastDbConnectAttempt > 30000) {
    lastDbConnectAttempt = Date.now();
    try {
      await connectDB();
    } catch {
      // Handled below
    }
  }

  if (!isDbConnected()) {
    // In offline or non-connected environments, fall back to the curated seed catalog
    const raw = (input || '').trim();
    if (!raw) {
      return {
        success: false,
        message: 'Please provide a movie title.',
        supportedMovies: seedMovies.map(m => m.title),
      };
    }
    const cleaned = cleanTitle(raw);

    const found = seedMovies.find(m =>
      m.movieId.toLowerCase() === raw.toLowerCase() ||
      cleanTitle(m.title) === cleaned ||
      (m.aliases && m.aliases.some(a => cleanTitle(a) === cleaned)) ||
      isCorrectGuess(raw, m) ||
      cleanTitle(m.title).includes(cleaned) ||
      (cleaned.length >= 3 && cleanTitle(m.title).includes(cleaned))
    );

    if (found) {
      return {
        success: true,
        movie: found,
        chunkCount: found.chunkCount || 6,
      };
    }

    return {
      success: false,
      message: `Movie "${raw}" is not yet in our database. Please select from our supported movies: ${seedMovies.slice(0, 8).map(m => m.title).join(', ')}.`,
      supportedMovies: seedMovies.map(m => m.title),
    };
  }

  if (!input || typeof input !== 'string') {
    const supported = await getSupportedMovieTitles();
    return {
      success: false,
      message: 'Please provide a movie title.',
      supportedMovies: supported,
    };
  }

  const raw = input.trim();
  const cleaned = cleanTitle(raw);

  // 1. Direct movieId, title, originalTitle, or alias match
  const directMatch = await Movie.findByTitleOrAlias(raw);
  if (directMatch) return verifyMovieChunks(directMatch);

  // 2. Fuzzy match against all available movies in DB
  const allMovies = await Movie.findAllSummaries();

  for (const m of allMovies) {
    if (isCorrectGuess(raw, m) || cleanTitle(m.title) === cleaned || (m.aliases && m.aliases.some(a => cleanTitle(a) === cleaned))) {
      const fullMovie = await Movie.findByMovieId(m.movieId);
      if (fullMovie) return verifyMovieChunks(fullMovie);
    }
  }

  // 3. Partial substring match as fallback
  for (const m of allMovies) {
    const mClean = cleanTitle(m.title);
    if (mClean.includes(cleaned) || cleaned.includes(mClean)) {
      const fullMovie = await Movie.findByMovieId(m.movieId);
      if (fullMovie) return verifyMovieChunks(fullMovie);
    }
  }

  // Not found: return clear guidance with supported movies
  const supported = allMovies.map(m => m.title);
  return {
    success: false,
    message: `Movie "${raw}" is not yet in our database. Please select from our supported movies: ${supported.slice(0, 8).join(', ')}${supported.length > 8 ? ', etc.' : ''}.`,
    supportedMovies: supported,
  };
}

async function verifyMovieChunks(movie) {
  const chunkCount = await MovieChunk.countByMovieId(movie.movieId);
  if (chunkCount === 0) {
    return {
      success: false,
      message: `Movie "${movie.title}" exists in our catalog but has no verified canon lore chunks yet.`,
      supportedMovies: await getSupportedMovieTitles(),
    };
  }
  return {
    success: true,
    movie,
    chunkCount,
  };
}

export async function getSupportedMovieTitles() {
  if (!isDbConnected()) {
    try {
      await connectDB();
    } catch {
      return seedMovies.map(m => m.title);
    }
  }
  if (!isDbConnected()) return seedMovies.map(m => m.title);
  const movies = await Movie.findAllSummaries();
  return movies.map(m => m.title);
}

/**
 * Centralized evaluator for movie release status.
 * Returns enriched payload separating releaseStatus from storyline availability.
 */
export function getMovieReleaseInfo(movie) {
  return releaseStatusService.getReleaseStatus(movie);
}

/**
 * Determines whether a movie is strictly upcoming or unreleased.
 * Returns false for released movies and unknown release information.
 */
export function isMovieUnreleased(movie) {
  if (!movie) return false;
  const statusInfo = releaseStatusService.getReleaseStatus(movie);
  return statusInfo.releaseStatus === 'upcoming' || statusInfo.releaseStatus === 'unreleased';
}
