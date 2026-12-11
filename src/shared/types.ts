export type GamePhase = 'LOBBY' | 'VOTING' | 'REVEAL' | 'PODIUM';

export type AvatarId =
  | 'star'
  | 'bolt'
  | 'smile'
  | 'glasses'
  | 'crown'
  | 'vinyl'
  | 'cat'
  | 'robot';

export type ReactionEmoji = '🔥' | '😂' | '😱' | '👏' | '🤯';

export interface RoomSettings {
  totalRounds: 5 | 8 | 10;
  roundDurationSeconds: 15 | 20 | 30;
  customTopics: string[];
}

export interface PlayerView {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  score: number;
  isHost: boolean;
  isBot: boolean;
  isReady: boolean;
  hasSubmitted: boolean;
  connected: boolean;
}

export interface PlayerRoundOutcome {
  playerId: string;
  playerName: string;
  avatar: AvatarId;
  color: string;
  isBot: boolean;
  rating: number | null;
  guess: number | null;
  pointsEarned: number;
  diff: number | null;
  totalScoreAfter: number;
}

export interface RoundResult {
  roundNumber: number;
  topic: string;
  realAverage: number;
  exactAverageRaw: number;
  outcomes: PlayerRoundOutcome[];
  bullseyePlayerIds: string[];
  closestPlayerIds: string[];
  controversialPlayerId: string | null;
}

export interface MatchAward {
  id: 'mind_reader' | 'controversial' | 'steady_hand';
  title: string;
  subtitle: string;
  playerId: string;
  playerName: string;
  avatar: AvatarId;
  color: string;
  statLabel: string;
}

export interface RoomState {
  roomId: string;
  phase: GamePhase;
  hostId: string;
  settings: RoomSettings;
  players: PlayerView[];
  currentRound: number;
  totalRounds: number;
  currentTopic: string | null;
  roundEndsAt: number | null;
  serverNow: number;
  currentResult: RoundResult | null;
  history: RoundResult[];
  awards: MatchAward[];
}

export interface LiveReaction {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  emoji: ReactionEmoji;
  createdAt: number;
}

export interface JoinProfilePayload {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;
}

export interface ActionResponse {
  ok: boolean;
  error?: string;
  roomId?: string;
}
