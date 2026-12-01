import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    roomCode: row.room_code,
    mode: row.mode,
    status: row.status,
    hostId: row.host_id,
    players: row.players ?? [],
    maxPlayers: row.max_players ?? 2,
    currentRoundNumber: row.current_round_number ?? 1,
    totalRounds: row.total_rounds ?? 3,
    selectedMovieId: row.selected_movie_id ?? '',
    roomState: row.room_state ?? {},
    lastActive: row.last_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    room_code: data.roomCode,
    mode: data.mode,
    status: data.status ?? 'lobby',
    host_id: data.hostId,
    players: Array.isArray(data.players) ? data.players : [],
    max_players: data.maxPlayers ?? 2,
    current_round_number: data.currentRoundNumber ?? 1,
    total_rounds: data.totalRounds ?? 3,
    selected_movie_id: data.selectedMovieId ?? '',
    room_state: data.roomState ?? {},
    last_active: data.lastActive ? new Date(data.lastActive).toISOString() : new Date().toISOString(),
  };
}

export const GameRoom = {
  async create(roomData) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('game_rooms')
      .upsert(toRow(roomData), { onConflict: 'room_code' })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async findByRoomCode(roomCode) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('game_rooms')
      .select('*')
      .eq('room_code', roomCode)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },
};
