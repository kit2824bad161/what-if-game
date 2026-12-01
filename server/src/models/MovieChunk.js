import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    movieId: row.movie_id,
    chunkIndex: row.chunk_index,
    sectionType: row.section_type,
    chunkText: row.chunk_text,
    metadata: row.metadata ?? { characters: [], events: [], importance: 'high' },
    sourceAttribution: row.source_attribution ?? {
      source: 'Curated Movie Canon & Verified Script Knowledge Base',
      license: 'Educational / Interactive RAG Analysis',
    },
    embedding: row.embedding ?? [],
    embeddingModel: row.embedding_model ?? 'whatif-semantic-v1',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    movie_id: data.movieId,
    chunk_index: data.chunkIndex,
    section_type: data.sectionType,
    chunk_text: data.chunkText,
    metadata: data.metadata ?? { characters: [], events: [], importance: 'high' },
    source_attribution: data.sourceAttribution ?? {
      source: 'Curated Movie Canon & Verified Script Knowledge Base',
      license: 'Educational / Interactive RAG Analysis',
    },
    embedding: Array.isArray(data.embedding) ? data.embedding : [],
    embedding_model: data.embeddingModel ?? 'whatif-semantic-v1',
  };
}

export const MovieChunk = {
  async findByMovieId(movieId, { sectionType = null } = {}) {
    const supabase = requireSupabase();
    let query = supabase
      .from('movie_chunks')
      .select('*')
      .eq('movie_id', movieId);

    if (sectionType) {
      query = query.eq('section_type', sectionType);
    }

    const { data, error } = await query.order('chunk_index', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async countByMovieId(movieId) {
    const supabase = requireSupabase();
    const { count, error } = await supabase
      .from('movie_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('movie_id', movieId);

    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  async countAll() {
    const supabase = requireSupabase();
    const { count, error } = await supabase
      .from('movie_chunks')
      .select('id', { count: 'exact', head: true });

    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  async countBySectionType() {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('movie_chunks')
      .select('section_type');

    if (error) throw new Error(error.message);

    const counts = {};
    for (const row of data || []) {
      counts[row.section_type] = (counts[row.section_type] || 0) + 1;
    }
    return counts;
  },

  async deleteByMovieId(movieId) {
    const supabase = requireSupabase();
    const { error } = await supabase
      .from('movie_chunks')
      .delete()
      .eq('movie_id', movieId);

    if (error) throw new Error(error.message);
  },

  async insertMany(chunks) {
    if (!Array.isArray(chunks) || chunks.length === 0) return [];
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('movie_chunks')
      .insert(chunks.map(toRow))
      .select();

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },
};
