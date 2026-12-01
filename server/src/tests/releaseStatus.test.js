import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { releaseStatusService } from '../services/release/releaseStatusService.js';
import { isMovieUnreleased, getMovieReleaseInfo } from '../utils/movieLookup.js';

describe('Centralized Release Status & OTT Resolution Suite', () => {

  it('Case 1: Theatrical released movie is marked released with isReleased: true', () => {
    const movie = {
      title: 'Vikram',
      releaseYear: 2022,
      releaseDate: '2022-06-03',
      director: 'Lokesh Kanagaraj',
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'released');
    assert.equal(status.isReleased, true);
    assert.equal(isMovieUnreleased(movie), false);
  });

  it('Case 2: Movie released exclusively on OTT is marked released with platform details', () => {
    const movie = {
      title: 'Soorarai Pottru',
      releaseYear: 2020,
      releaseDate: '2020-11-12',
      ottPlatform: 'Amazon Prime Video',
      ottReleaseDate: '2020-11-12',
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'released');
    assert.equal(status.isReleased, true);
    assert.equal(status.ottPlatform, 'Amazon Prime Video');
    assert.equal(isMovieUnreleased(movie), false);
  });

  it('Case 3: Dorothy on Netflix is recognized as released with ottPlatform: Netflix', () => {
    const movie = {
      title: 'Dorothy',
      releaseYear: 2026,
      releaseDate: '2026-10-23',
      director: 'Karthik Subbaraj',
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'released', 'Dorothy must be marked released');
    assert.equal(status.isReleased, true, 'Dorothy must have isReleased: true');
    assert.equal(status.ottPlatform, 'Netflix', 'Dorothy must identify Netflix as OTT platform');
    assert.equal(isMovieUnreleased(movie), false, 'Dorothy must not be unreleased');
  });

  it('Case 4: Upcoming future theatrical film is marked upcoming', () => {
    const nextYear = new Date().getFullYear() + 2;
    const movie = {
      title: 'Avengers: Secret Wars',
      releaseYear: nextYear,
      releaseDate: `${nextYear}-05-07`,
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'upcoming');
    assert.equal(status.isReleased, false);
    assert.equal(isMovieUnreleased(movie), true);
  });

  it('Case 5: Movie with missing or unknown release date is classified as unknown, not unreleased', () => {
    const movie = {
      title: 'Experimental Indie Project',
      releaseYear: null,
      releaseDate: null,
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'unknown');
    assert.equal(status.isReleased, null);
    assert.equal(isMovieUnreleased(movie), false, 'Unknown status must not trigger unreleased lock');
  });

  it('Case 6: Released movie with missing storyline chunks maintains released status', () => {
    const movie = {
      title: 'Newly Released Hit',
      releaseYear: 2025,
      releaseDate: '2025-01-10',
      isReleased: true,
      plotSummary: '', // No full plot summary yet
    };

    const status = releaseStatusService.getReleaseStatus(movie);
    assert.equal(status.releaseStatus, 'released');
    assert.equal(status.isReleased, true);
    assert.equal(isMovieUnreleased(movie), false);

    // Verify fields can be separated independently
    const enrichedMovie = {
      ...movie,
      releaseStatus: status.releaseStatus,
      storylineAvailable: Boolean(movie.plotSummary && movie.plotSummary.length > 50),
      plotChunksAvailable: false,
    };

    assert.equal(enrichedMovie.releaseStatus, 'released');
    assert.equal(enrichedMovie.storylineAvailable, false);
    assert.equal(enrichedMovie.plotChunksAvailable, false);
  });

  it('Case 7: getMovieReleaseInfo delegates correctly to centralized service', () => {
    const dorothy = { title: 'Dorothy', releaseYear: 2026 };
    const info = getMovieReleaseInfo(dorothy);
    assert.equal(info.releaseStatus, 'released');
    assert.equal(info.ottPlatform, 'Netflix');

    const avatar = { title: 'Avatar 5', releaseYear: 2031 };
    const avatarInfo = getMovieReleaseInfo(avatar);
    assert.equal(avatarInfo.releaseStatus, 'upcoming');
    assert.equal(avatarInfo.isReleased, false);
  });

  it('Case 8: OTT detection from streaming text phrases', () => {
    const streamingMovie = {
      title: 'Direct To OTT Thriller',
      releaseYear: 2026,
      releaseDate: '2026-03-01',
      overview: 'Released on Disney+ Hotstar for digital streaming.',
    };

    const status = releaseStatusService.getReleaseStatus(streamingMovie);
    assert.equal(status.releaseStatus, 'released');
    assert.equal(status.isReleased, true);
    assert.equal(status.ottPlatform, 'Disney+ Hotstar');
  });

  it('Case 9: Verified registry takes precedence over fuzzy heuristics', () => {
    const coolie = {
      title: 'Coolie',
      releaseYear: 2025,
      director: 'Lokesh Kanagaraj',
    };

    const status = releaseStatusService.getReleaseStatus(coolie);
    assert.equal(status.releaseStatus, 'released');
    assert.equal(status.isReleased, true);
    assert.equal(isMovieUnreleased(coolie), false);
  });

});

