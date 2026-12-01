import { requireSupabase } from '../config/db.js';

function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    roomCode: row.room_code,
    roundNumber: row.round_number,
    mode: row.mode,
    publicScenario: row.public_scenario ?? '',
    privateData: row.private_data ?? {},
    submissions: row.submissions ?? [],
    aiJudgeReport: row.ai_judge_report ?? {},
    isRevealed: Boolean(row.is_revealed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRow(data) {
  return {
    room_code: data.roomCode,
    round_number: data.roundNumber,
    mode: data.mode,
    public_scenario: data.publicScenario ?? '',
    private_data: data.privateData ?? {},
    submissions: Array.isArray(data.submissions) ? data.submissions : [],
    ai_judge_report: data.aiJudgeReport ?? {},
    is_revealed: Boolean(data.isRevealed),
  };
}

export const GameRound = {
  async create(roundData) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('game_rounds')
      .insert(toRow(roundData))
      .select()
      .single();

    if (error) throw new Error(error.message);
    return fromRow(data);
  },

  async findByRoomCode(roomCode) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('game_rounds')
      .select('*')
      .eq('room_code', roomCode)
      .order('round_number', { ascending: true });

    if (error) throw new Error(error.message);
    return (data || []).map(fromRow);
  },
};
