import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    timelineId: row.timeline_id,
    guestId: row.guest_id,
    movieId: row.movie_id,
    movieTitle: row.movie_title,
    posterUrl: row.poster_url ?? '',
    customTitle: row.custom_title ?? 'Untitled Alternate Universe',
    initialScenario: row.initial_scenario,
    initialBranches: row.initial_branches ?? [],
    activeBranchId: row.active_branch_id ?? '',
    turns: row.turns ?? [],
    currentSummary: row.current_summary ?? '',
    isSaved: Boolean(row.is_saved),
    mode: row.mode ?? 'solo',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    timeline_id: data.timelineId,
    guest_id: data.guestId,
    movie_id: data.movieId,
    movie_title: data.movieTitle,
    poster_url: data.posterUrl ?? '',
    custom_title: data.customTitle ?? 'Untitled Alternate Universe',
    initial_scenario: data.initialScenario,
    initial_branches: Array.isArray(data.initialBranches) ? data.initialBranches : [],
    active_branch_id: data.activeBranchId ?? '',
    turns: Array.isArray(data.turns) ? data.turns : [],
    current_summary: data.currentSummary ?? '',
    is_saved: data.isSaved !== undefined ? Boolean(data.isSaved) : false,
    mode: data.mode ?? 'solo',
  };
}

export const StoryTimeline = {
  async findSavedByGuestId(guestId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('story_timelines')
      .select('*')
      .eq('guest_id', guestId)
      .eq('is_saved', true)
      .order('updated_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },

  async findByTimelineId(timelineId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('story_timelines')
      .select('*')
      .eq('timeline_id', timelineId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async create(timelineData) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('story_timelines')
      .insert(toRow(timelineData))
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async updateByTimelineId(timelineId, updates) {
    const supabase = requireSupabase();
    const patch = {};
    if (updates.customTitle !== undefined) patch.custom_title = updates.customTitle;
    if (updates.isSaved !== undefined) patch.is_saved = updates.isSaved;
    if (updates.activeBranchId !== undefined) patch.active_branch_id = updates.activeBranchId;
    if (updates.turns !== undefined) patch.turns = updates.turns;
    if (updates.currentSummary !== undefined) patch.current_summary = updates.currentSummary;

    const { data, error } = await supabase
      .from('story_timelines')
      .update(patch)
      .eq('timeline_id', timelineId)
      .select()
      .maybeSingle();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async appendTurn(timelineId, turn) {
    const existing = await this.findByTimelineId(timelineId);
    if (!existing) return null;

    const updatedTurns = [
      ...(existing.turns || []),
      {
        ...turn,
        turnNumber: (existing.turns || []).length + 1,
        createdAt: new Date().toISOString(),
      },
    ];

    const summary = turn.narrativeText ? turn.narrativeText.slice(0, 300) : existing.currentSummary;
    return this.updateByTimelineId(timelineId, {
      turns: updatedTurns,
      currentSummary: summary,
    });
  },

  async deleteByTimelineId(timelineId) {
    const supabase = requireSupabase();
    const { count, error } = await supabase
      .from('story_timelines')
      .delete({ count: 'exact' })
      .eq('timeline_id', timelineId);

    if (error) throw new Error(error.message);
    return { deletedCount: count ?? 0 };
  },
};
