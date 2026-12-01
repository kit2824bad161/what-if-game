import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    roomCode: row.room_code,
    mode: row.mode,
    players: row.players ?? [],
    winnerId: row.winner_id ?? '',
    winnerName: row.winner_name ?? '',
    isDraw: Boolean(row.is_draw),
    roundHistory: row.round_history ?? [],
    aiSummary: row.ai_summary ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    room_code: data.roomCode,
    mode: data.mode,
    players: Array.isArray(data.players) ? data.players : [],
    winner_id: data.winnerId ?? '',
    winner_name: data.winnerName ?? '',
    is_draw: Boolean(data.isDraw),
    round_history: Array.isArray(data.roundHistory) ? data.roundHistory : [],
    ai_summary: data.aiSummary ?? '',
  };
}

export const MatchResult = {
  async create(resultData) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('match_results')
      .insert(toRow(resultData))
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async findByRoomCode(roomCode) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('match_results')
      .select('*')
      .eq('room_code', roomCode)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },
};
