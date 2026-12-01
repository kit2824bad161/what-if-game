import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    movieId: row.movie_id,
    tmdbId: row.tmdb_id ?? null,
    title: row.title,
    originalTitle: row.original_title ?? '',
    aliases: row.aliases ?? [],
    releaseYear: row.release_year,
    language: row.language,
    languageLabel: row.language_label ?? 'Tamil',
    genres: row.genres ?? [],
    director: row.director ?? '',
    overview: row.overview,
    plotSummary: row.plot_summary ?? '',
    posterUrl: row.poster_url ?? '',
    backdropUrl: row.backdrop_url ?? '',
    characters: row.characters ?? [],
    canonEvents: row.canon_events ?? [],
    worldRules: row.world_rules ?? [],
    isReleased: row.is_released ?? true,
    releaseStatus: row.release_status ?? 'released',
    releaseDate: row.release_date ?? '',
    ottPlatform: row.ott_platform ?? '',
    ottReleaseDate: row.ott_release_date ?? '',
    storylineAvailable: row.storyline_available ?? true,
    canonDataVerified: row.canon_data_verified ?? true,
    plotChunksAvailable: row.plot_chunks_available ?? true,
    dataStatus: row.data_status ?? 'verified',
    chunkCount: row.chunk_count ?? 0,
    sourceAttribution: row.source_attribution ?? { sources: [] },
    isFeatured: row.is_featured ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    movie_id: data.movieId,
    tmdb_id: data.tmdbId ?? null,
    title: data.title,
    original_title: data.originalTitle ?? '',
    aliases: Array.isArray(data.aliases) ? data.aliases : [],
    release_year: data.releaseYear,
    language: data.language,
    language_label: data.languageLabel ?? 'Tamil',
    genres: Array.isArray(data.genres) ? data.genres : [],
    director: data.director ?? '',
    overview: data.overview ?? '',
    plot_summary: data.plotSummary ?? '',
    poster_url: data.posterUrl ?? '',
    backdrop_url: data.backdropUrl ?? '',
    characters: Array.isArray(data.characters) ? data.characters : [],
    canon_events: Array.isArray(data.canonEvents) ? data.canonEvents : [],
    world_rules: Array.isArray(data.worldRules) ? data.worldRules : [],
    is_released: data.isReleased !== undefined ? Boolean(data.isReleased) : true,
    release_status: data.releaseStatus ?? 'released',
    release_date: data.releaseDate ?? '',
    ott_platform: data.ottPlatform ?? '',
    ott_release_date: data.ottReleaseDate ?? '',
    storyline_available: data.storylineAvailable !== undefined ? Boolean(data.storylineAvailable) : true,
    canon_data_verified: data.canonDataVerified !== undefined ? Boolean(data.canonDataVerified) : true,
    plot_chunks_available: data.plotChunksAvailable !== undefined ? Boolean(data.plotChunksAvailable) : true,
    data_status: data.dataStatus ?? 'verified',
    chunk_count: data.chunkCount ?? 0,
    source_attribution: data.sourceAttribution ?? { sources: [], lastVerified: new Date().toISOString() },
    is_featured: Boolean(data.isFeatured),
  };
}

const LIST_COLUMNS = [
  'id',
  'movie_id',
  'tmdb_id',
  'title',
  'original_title',
  'aliases',
  'release_year',
  'language',
  'language_label',
  'genres',
  'director',
  'overview',
  'poster_url',
  'backdrop_url',
  'characters',
  'canon_events',
  'world_rules',
  'is_released',
  'release_status',
  'release_date',
  'ott_platform',
  'ott_release_date',
  'storyline_available',
  'canon_data_verified',
  'plot_chunks_available',
  'data_status',
  'chunk_count',
  'source_attribution',
  'is_featured',
  'created_at',
  'updated_at',
].join(', ');

export const Movie = {
  async findAll({ language, genre, search, page = 1, limit = 24, excludePlotSummary = true } = {}) {
    const supabase = requireSupabase();
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 24);
    const skip = (pageNum - 1) * limitNum;

    let query = supabase
      .from('movies')
      .select(excludePlotSummary ? LIST_COLUMNS : '*', { count: 'exact' });

    if (language && language !== 'all') {
      query = query.eq('language', language);
    }

    if (genre && genre !== 'all') {
      query = query.contains('genres', [genre]);
    }

    if (search && search.trim()) {
      const term = search.trim().replace(/[,()]/g, ' ').trim();
      if (term) {
        query = query.or(
          `title.ilike.%${term}%,original_title.ilike.%${term}%,overview.ilike.%${term}%,director.ilike.%${term}%`
        );
      }
    }

    const { data, count, error } = await query
      .order('is_featured', { ascending: false })
      .order('release_year', { ascending: false })
      .range(skip, skip + limitNum - 1);

    if (error) throw new Error(error.message);
    return {
      data: (data || []).map(fromRow),
      total: count ?? 0,
    };
  },

  async findFeatured(limit = 6) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('movies')
      .select('*')
      .eq('is_featured', true)
      .order('release_year', { ascending: false })
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async findByMovieId(movieId) {
    if (!movieId) return null;
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('movies')
      .select('*')
      .eq('movie_id', movieId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async findByTitleOrAlias(identifier) {
    if (!identifier || typeof identifier !== 'string') return null;
    const trimmed = identifier.trim();
    if (!trimmed) return null;

    // 1. Direct movieId match
    const byId = await this.findByMovieId(trimmed.toLowerCase());
    if (byId) return byId;

    // 2. Case-insensitive title, originalTitle, or aliases match
    const supabase = requireSupabase();
    const { data, error } = await supabase.from('movies').select('*');
    if (error) throw new Error(error.message);

    const lower = trimmed.toLowerCase();
    const match = (data || []).find((m) => {
      if ((m.title || '').toLowerCase() === lower) return true;
      if ((m.original_title || '').toLowerCase() === lower) return true;
      if (Array.isArray(m.aliases) && m.aliases.some((a) => (a || '').toLowerCase() === lower)) return true;
      return false;
    });

    return fromRow(match);
  },

  async findAllSummaries() {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('movies')
      .select('movie_id, title, original_title, aliases, release_year, chunk_count, language_label, poster_url, director');

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async findAllFull() {
    const supabase = requireSupabase();
    const { data, error } = await supabase.from('movies').select('*');
    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async upsert(movieData) {
    const supabase = requireSupabase();
    const row = toRow(movieData);
    const { data, error } = await supabase
      .from('movies')
      .upsert(row, { onConflict: 'movie_id' })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async updateByMovieId(movieId, updates) {
    const supabase = requireSupabase();
    const patch = {};
    if (updates.releaseStatus !== undefined) patch.release_status = updates.releaseStatus;
    if (updates.isReleased !== undefined) patch.is_released = updates.isReleased;
    if (updates.ottPlatform !== undefined) patch.ott_platform = updates.ottPlatform;
    if (updates.ottReleaseDate !== undefined) patch.ott_release_date = updates.ottReleaseDate;
    if (updates.storylineAvailable !== undefined) patch.storyline_available = updates.storylineAvailable;
    if (updates.canonDataVerified !== undefined) patch.canon_data_verified = updates.canonDataVerified;
    if (updates.plotChunksAvailable !== undefined) patch.plot_chunks_available = updates.plotChunksAvailable;
    if (updates.chunkCount !== undefined) patch.chunk_count = updates.chunkCount;
    if (updates.dataStatus !== undefined) patch.data_status = updates.dataStatus;

    const { data, error } = await supabase
      .from('movies')
      .update(patch)
      .eq('movie_id', movieId)
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async count(filter = {}) {
    const supabase = requireSupabase();
    let query = supabase.from('movies').select('movie_id', { count: 'exact', head: true });
    if (filter.dataStatus) {
      query = query.eq('data_status', filter.dataStatus);
    }
    const { count, error } = await query;
    if (error) throw new Error(error.message);
    return count ?? 0;
  },
};
