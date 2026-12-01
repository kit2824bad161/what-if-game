import { config } from '../../config/env.js';

/**
 * Service for querying TMDB API for official theatrical and OTT release dates
 */
export class TmdbService {
  constructor() {
    this.apiKey = (config.tmdb.apiKey || '').trim();
    this.baseUrl = 'https://api.themoviedb.org/3';
    this.timeoutMs = 6000;
  }

  get isConfigured() {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  async _fetch(endpoint) {
    if (!this.isConfigured) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const url = `${this.baseUrl}${endpoint}${endpoint.includes('?') ? '&' : '?'}api_key=${this.apiKey}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn(`[TmdbService] Request error for "${endpoint}": ${err.message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Search TMDB for a movie by title and optional year
   */
  async searchMovie(title, year = null) {
    if (!title || !this.isConfigured) return null;
    const query = encodeURIComponent(title.trim());
    let endpoint = `/search/movie?query=${query}`;
    if (year) endpoint += `&year=${year}`;

    const data = await this._fetch(endpoint);
    if (!data || !data.results || data.results.length === 0) {
      // Retry without year if year was strict
      if (year) {
        const fallbackData = await this._fetch(`/search/movie?query=${query}`);
        return fallbackData?.results?.[0] || null;
      }
      return null;
    }

    return data.results[0];
  }

  /**
   * Fetch official release dates (theatrical, digital/OTT, premiere) from TMDB
   * TMDB release types:
   * 1 = Premiere
   * 2 = Theatrical (limited)
   * 3 = Theatrical
   * 4 = Digital / OTT
   * 5 = Physical
   * 6 = TV
   */
  async getReleaseDates(tmdbId) {
    if (!tmdbId || !this.isConfigured) return null;
    const data = await this._fetch(`/movie/${tmdbId}/release_dates`);
    if (!data || !data.results) return null;

    let earliestDate = null;
    let earliestOttDate = null;
    let earliestTheatricalDate = null;

    const allDates = [];

    for (const country of data.results) {
      for (const item of (country.release_dates || [])) {
        if (!item.release_date) continue;
        const rDate = new Date(item.release_date);
        if (isNaN(rDate.getTime())) continue;

        allDates.push({
          country: country.iso_3166_1,
          type: item.type,
          date: item.release_date,
          parsedDate: rDate,
        });

        // Track digital / OTT releases (Type 4)
        if (item.type === 4) {
          if (!earliestOttDate || rDate < earliestOttDate) {
            earliestOttDate = rDate;
          }
        }

        // Track theatrical releases (Type 2 or 3)
        if (item.type === 2 || item.type === 3) {
          if (!earliestTheatricalDate || rDate < earliestTheatricalDate) {
            earliestTheatricalDate = rDate;
          }
        }

        if (!earliestDate || rDate < earliestDate) {
          earliestDate = rDate;
        }
      }
    }

    return {
      earliestDate,
      earliestOttDate,
      earliestTheatricalDate,
      allDates,
    };
  }
}

export const tmdbService = new TmdbService();

