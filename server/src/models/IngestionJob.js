import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    jobId: row.job_id,
    movieId: row.movie_id,
    movieTitle: row.movie_title,
    status: row.status,
    stage: row.stage,
    chunksCreated: row.chunks_created ?? 0,
    errorLogs: row.error_logs ?? [],
    metadata: row.metadata ?? {
      source: 'TMDB & Curated Movie Knowledge Base',
      embeddingModel: 'whatif-semantic-v1',
      durationMs: 0,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    job_id: data.jobId,
    movie_id: data.movieId,
    movie_title: data.movieTitle,
    status: data.status ?? 'pending',
    stage: data.stage ?? 'metadata_fetch',
    chunks_created: data.chunksCreated ?? 0,
    error_logs: Array.isArray(data.errorLogs) ? data.errorLogs : [],
    metadata: data.metadata ?? {
      source: 'TMDB & Curated Movie Knowledge Base',
      embeddingModel: 'whatif-semantic-v1',
      durationMs: 0,
    },
  };
}

export const IngestionJob = {
  async create(jobData) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('ingestion_jobs')
      .insert(toRow(jobData))
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async updateByJobId(jobId, updates) {
    const supabase = requireSupabase();
    const patch = {};
    if (updates.status !== undefined) patch.status = updates.status;
    if (updates.stage !== undefined) patch.stage = updates.stage;
    if (updates.chunksCreated !== undefined) patch.chunks_created = updates.chunksCreated;
    if (updates.errorLogs !== undefined) patch.error_logs = updates.errorLogs;
    if (updates.metadata !== undefined) patch.metadata = updates.metadata;

    const { data, error } = await supabase
      .from('ingestion_jobs')
      .update(patch)
      .eq('job_id', jobId)
      .select()
      .maybeSingle();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async findRecent(limit = 30) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('ingestion_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async countAll() {
    const supabase = requireSupabase();
    const { count, error } = await supabase
      .from('ingestion_jobs')
      .select('job_id', { count: 'exact', head: true });

    if (error) throw new Error(error.message);
    return count ?? 0;
  },
};
