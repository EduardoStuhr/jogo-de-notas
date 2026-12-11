import {
  AVATAR_OPTIONS,
  BOT_PERSONAS,
  COLOR_OPTIONS,
  DEFAULT_TOPICS,
  REACTION_EMOJIS,
} from '../shared/topics.ts';
import type {
  ActionResponse,
  AvatarId,
  GamePhase,
  JoinProfilePayload,
  LiveReaction,
  MatchAward,
  PlayerRoundOutcome,
  PlayerView,
  ReactionEmoji,
  RoomSettings,
  RoomState,
  RoundResult,
} from '../shared/types.ts';

const MAX_PLAYERS = 10;
const MIN_PLAYERS = 2;

interface InternalPlayer {
  id: string;
  socketId: string | null;
  name: string;
  avatar: AvatarId;
  color: string;
  score: number;
  isBot: boolean;
  isReady: boolean;
  connected: boolean;
  botBias?: number;
  botVolatility?: number;
  botGuessSkill?: number;
  disconnectTimer?: ReturnType<typeof setTimeout>;
  lastReactionAt?: number;
}

interface RoundSubmission {
  rating: number;
  guess: number;
}

interface InternalRoom {
  roomId: string;
  phase: GamePhase;
  hostId: string;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  topicQueue: string[];
  usedTopics: Set<string>;
  currentRound: number;
  currentTopic: string | null;
  roundEndsAt: number | null;
  submissions: Map<string, RoundSubmission>;
  currentResult: RoundResult | null;
  history: RoundResult[];
  awards: MatchAward[];
  roundTimer?: ReturnType<typeof setTimeout>;
  botTimers: Map<string, ReturnType<typeof setTimeout>>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  currentTopicBaseAppeal: number;
}

export interface ManagerCallbacks {
  onStateChange: (roomId: string, state: RoomState) => void;
  onReaction: (roomId: string, reaction: LiveReaction) => void;
}

const VALID_AVATARS = new Set<string>(AVATAR_OPTIONS.map((a) => a.id));
const VALID_COLORS = new Set<string>(COLOR_OPTIONS.map((c) => c.hex));
const VALID_REACTIONS = new Set<string>(REACTION_EMOJIS.map((r) => r.emoji));

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 18);
}

function sanitizeAvatar(raw: string): AvatarId {
  return VALID_AVATARS.has(raw) ? (raw as AvatarId) : 'star';
}

function sanitizeColor(raw: string): string {
  return VALID_COLORS.has(raw) ? raw : COLOR_OPTIONS[0].hex;
}

function normalizeRoomId(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

function hashTopicAppeal(topic: string): number {
  let hash = 0;
  for (let i = 0; i < topic.length; i += 1) {
    hash = (hash * 31 + topic.charCodeAt(i)) % 997;
  }
  // Base topic appeal between 3.2 and 7.8 so averages feel natural and varied
  return 3.2 + (hash / 997) * 4.6;
}

export class GameManager {
  private rooms = new Map<string, InternalRoom>();
  private socketToSession = new Map<string, { roomId: string; playerId: string }>();
  private callbacks: ManagerCallbacks;

  constructor(callbacks: ManagerCallbacks) {
    this.callbacks = callbacks;
  }

  public getRoomState(rawRoomId: string): RoomState | null {
    const roomId = normalizeRoomId(rawRoomId);
    const room = this.rooms.get(roomId);
    return room ? this.serializeRoom(room) : null;
  }

  public getRoomSummary(rawRoomId: string): {
    exists: boolean;
    roomId: string;
    playerCount: number;
    phase?: GamePhase;
  } {
    const roomId = normalizeRoomId(rawRoomId);
    const room = this.rooms.get(roomId);
    if (!room) {
      return { exists: false, roomId, playerCount: 0 };
    }
    return {
      exists: true,
      roomId: room.roomId,
      playerCount: room.players.size,
      phase: room.phase,
    };
  }

  private generateRoomId(): string {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const digits = Math.floor(100 + Math.random() * 900);
      const code = `NOTAS${digits}`;
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `NOTAS${suffix}`;
  }

  private serializeRoom(room: InternalRoom): RoomState {
    const players: PlayerView[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.score,
      isHost: p.id === room.hostId,
      isBot: p.isBot,
      isReady: p.id === room.hostId ? true : p.isReady,
      hasSubmitted: room.submissions.has(p.id),
      connected: p.connected,
    }));

    return {
      roomId: room.roomId,
      phase: room.phase,
      hostId: room.hostId,
      settings: {
        totalRounds: room.settings.totalRounds,
        roundDurationSeconds: room.settings.roundDurationSeconds,
        customTopics: [...room.settings.customTopics],
      },
      players,
      currentRound: room.currentRound,
      totalRounds: room.settings.totalRounds,
      currentTopic: room.currentTopic,
      roundEndsAt: room.roundEndsAt,
      serverNow: Date.now(),
      currentResult: room.currentResult,
      history: room.history,
      awards: room.awards,
    };
  }

  private emitRoom(room: InternalRoom): void {
    this.callbacks.onStateChange(room.roomId, this.serializeRoom(room));
  }

  private clearRoundTimers(room: InternalRoom): void {
    if (room.roundTimer) {
      clearTimeout(room.roundTimer);
      room.roundTimer = undefined;
    }
    for (const timer of room.botTimers.values()) {
      clearTimeout(timer);
    }
    room.botTimers.clear();
  }

  private scheduleRoomCleanupIfEmpty(room: InternalRoom): void {
    const hasConnectedHuman = Array.from(room.players.values()).some(
      (p) => !p.isBot && p.connected
    );
    if (hasConnectedHuman) {
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = undefined;
      }
      return;
    }

    if (!room.cleanupTimer) {
      room.cleanupTimer = setTimeout(() => {
        const stillNoHumans = Array.from(room.players.values()).every(
          (p) => p.isBot || !p.connected
        );
        if (stillNoHumans) {
          this.clearRoundTimers(room);
          for (const p of room.players.values()) {
            if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
          }
          this.rooms.delete(room.roomId);
        }
      }, 120_000);
    }
  }

  private ensureValidHost(room: InternalRoom): void {
    const currentHost = room.players.get(room.hostId);
    if (currentHost && !currentHost.isBot && currentHost.connected) {
      return;
    }
    const connectedHuman = Array.from(room.players.values()).find(
      (p) => !p.isBot && p.connected
    );
    if (connectedHuman) {
      room.hostId = connectedHuman.id;
      connectedHuman.isReady = true;
      return;
    }
    const anyHuman = Array.from(room.players.values()).find((p) => !p.isBot);
    if (anyHuman) {
      room.hostId = anyHuman.id;
      anyHuman.isReady = true;
    }
  }

  public createRoom(socketId: string, profile: JoinProfilePayload, assignedRoomId?: string): ActionResponse {
    const cleanName = sanitizeName(profile.name || '');
    if (cleanName.length < 2) {
      return { ok: false, error: 'Digite um apelido com pelo menos 2 caracteres.' };
    }

    this.detachSocket(socketId, true);

    const roomId = assignedRoomId ?? this.generateRoomId();
    const playerId = (profile.playerId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 48);

    const hostPlayer: InternalPlayer = {
      id: playerId,
      socketId,
      name: cleanName,
      avatar: sanitizeAvatar(profile.avatar),
      color: sanitizeColor(profile.color),
      score: 0,
      isBot: false,
      isReady: true,
      connected: true,
    };

    const room: InternalRoom = {
      roomId,
      phase: 'LOBBY',
      hostId: playerId,
      settings: {
        totalRounds: 8,
        roundDurationSeconds: 20,
        customTopics: [],
      },
      players: new Map([[playerId, hostPlayer]]),
      topicQueue: [],
      usedTopics: new Set<string>(),
      currentRound: 0,
      currentTopic: null,
      roundEndsAt: null,
      submissions: new Map(),
      currentResult: null,
      history: [],
      awards: [],
      botTimers: new Map(),
      currentTopicBaseAppeal: 5.5,
    };

    this.rooms.set(roomId, room);
    this.socketToSession.set(socketId, { roomId, playerId });
    this.emitRoom(room);

    return { ok: true, roomId };
  }

  public joinRoom(
    socketId: string,
    rawRoomId: string,
    profile: JoinProfilePayload
  ): ActionResponse {
    const roomId = normalizeRoomId(rawRoomId || '');
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: `Sala "${roomId || rawRoomId}" não encontrada. Verifique o código ou crie uma nova.` };
    }

    const cleanName = sanitizeName(profile.name || '');
    if (cleanName.length < 2) {
      return { ok: false, error: 'Digite um apelido com pelo menos 2 caracteres.' };
    }

    const playerId = (profile.playerId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 48);

    // Check if this socket is already in another room
    const prevSession = this.socketToSession.get(socketId);
    if (prevSession && prevSession.roomId !== roomId) {
      this.detachSocket(socketId, true);
    }

    // Reconnection / idempotent join for existing playerId in the same room
    const existing = room.players.get(playerId);
    if (existing) {
      if (existing.disconnectTimer) {
        clearTimeout(existing.disconnectTimer);
        existing.disconnectTimer = undefined;
      }
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToSession.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.connected = true;
      if (room.phase === 'LOBBY') {
        existing.name = cleanName;
        existing.avatar = sanitizeAvatar(profile.avatar);
        existing.color = sanitizeColor(profile.color);
      }
      this.socketToSession.set(socketId, { roomId, playerId });
      this.ensureValidHost(room);
      this.scheduleRoomCleanupIfEmpty(room);
      this.emitRoom(room);
      return { ok: true, roomId };
    }

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Esta partida já começou. Aguarde a volta ao lobby para entrar.' };
    }

    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: 'Sala lotada (máximo de 10 jogadores).' };
    }

    const player: InternalPlayer = {
      id: playerId,
      socketId,
      name: cleanName,
      avatar: sanitizeAvatar(profile.avatar),
      color: sanitizeColor(profile.color),
      score: 0,
      isBot: false,
      isReady: false,
      connected: true,
    };

    room.players.set(playerId, player);
    this.socketToSession.set(socketId, { roomId, playerId });
    this.ensureValidHost(room);
    this.scheduleRoomCleanupIfEmpty(room);
    this.emitRoom(room);

    return { ok: true, roomId };
  }

  public getRoomIdForSocket(socketId: string): string | null {
    return this.socketToSession.get(socketId)?.roomId ?? null;
  }

  public detachSocket(socketId: string, explicitLeave: boolean): void {
    const session = this.socketToSession.get(socketId);
    if (!session) return;

    this.socketToSession.delete(socketId);
    const room = this.rooms.get(session.roomId);
    if (!room) return;

    const player = room.players.get(session.playerId);
    if (!player) return;

    // Ignore stale disconnect if player already reconnected on another socket
    if (player.socketId !== socketId) return;

    player.socketId = null;
    player.connected = false;

    if (explicitLeave) {
      if (player.disconnectTimer) {
        clearTimeout(player.disconnectTimer);
        player.disconnectTimer = undefined;
      }
      room.players.delete(player.id);
      room.submissions.delete(player.id);
      this.ensureValidHost(room);
      this.scheduleRoomCleanupIfEmpty(room);
      this.checkRoundCompletion(room);
      this.emitRoom(room);
      return;
    }

    // Accidental disconnect: keep slot briefly for seamless reconnect
    this.ensureValidHost(room);
    this.scheduleRoomCleanupIfEmpty(room);
    this.emitRoom(room);

    if (room.phase === 'LOBBY') {
      player.disconnectTimer = setTimeout(() => {
        if (!player.connected && room.phase === 'LOBBY') {
          room.players.delete(player.id);
          this.ensureValidHost(room);
          this.scheduleRoomCleanupIfEmpty(room);
          this.emitRoom(room);
        }
      }, 25_000);
    } else if (room.phase === 'VOTING') {
      this.checkRoundCompletion(room);
    }
  }

  public toggleReady(socketId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Só é possível mudar o status no lobby.' };
    }
    if (player.id === room.hostId) {
      player.isReady = true;
    } else {
      player.isReady = !player.isReady;
    }
    this.emitRoom(room);
    return { ok: true };
  }

  public updateSettings(
    socketId: string,
    payload: { totalRounds?: number; roundDurationSeconds?: number }
  ): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode alterar as configurações.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Configurações só podem ser alteradas no lobby.' };
    }

    if (payload.totalRounds === 5 || payload.totalRounds === 8 || payload.totalRounds === 10) {
      room.settings.totalRounds = payload.totalRounds;
    }
    if (
      payload.roundDurationSeconds === 15 ||
      payload.roundDurationSeconds === 20 ||
      payload.roundDurationSeconds === 30
    ) {
      room.settings.roundDurationSeconds = payload.roundDurationSeconds;
    }

    this.emitRoom(room);
    return { ok: true };
  }

  public addCustomTopic(socketId: string, rawTopic: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode adicionar temas personalizados.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Adicione temas antes de iniciar a partida.' };
    }

    const topic = (rawTopic || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (topic.length < 3) {
      return { ok: false, error: 'Digite um tema com pelo menos 3 caracteres.' };
    }
    if (room.settings.customTopics.length >= 20) {
      return { ok: false, error: 'Limite de 20 temas personalizados atingido.' };
    }
    const exists = room.settings.customTopics.some(
      (t) => t.toLowerCase() === topic.toLowerCase()
    );
    if (exists) {
      return { ok: false, error: 'Este tema já está na lista da sala.' };
    }

    room.settings.customTopics.push(topic);
    this.emitRoom(room);
    return { ok: true };
  }

  public removeCustomTopic(socketId: string, index: number): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId || room.phase !== 'LOBBY') {
      return { ok: false, error: 'Ação permitida apenas para o host no lobby.' };
    }
    if (!Number.isInteger(index) || index < 0 || index >= room.settings.customTopics.length) {
      return { ok: false, error: 'Tema inválido.' };
    }
    room.settings.customTopics.splice(index, 1);
    this.emitRoom(room);
    return { ok: true };
  }

  public addBot(socketId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode adicionar bots.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Só é possível adicionar bots no lobby.' };
    }
    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: 'Sala já está com o limite de 10 jogadores.' };
    }

    const usedNames = new Set(Array.from(room.players.values()).map((p) => p.name));
    const persona =
      BOT_PERSONAS.find((b) => !usedNames.has(b.name)) ??
      BOT_PERSONAS[room.players.size % BOT_PERSONAS.length];

    const botId = `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const botPlayer: InternalPlayer = {
      id: botId,
      socketId: null,
      name: usedNames.has(persona.name) ? `${persona.name} ${room.players.size}` : persona.name,
      avatar: persona.avatar,
      color: persona.color,
      score: 0,
      isBot: true,
      isReady: true,
      connected: true,
      botBias: persona.bias,
      botVolatility: persona.volatility,
      botGuessSkill: persona.guessSkill,
    };

    room.players.set(botId, botPlayer);
    this.emitRoom(room);
    return { ok: true };
  }

  public removeBot(socketId: string, botId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId || room.phase !== 'LOBBY') {
      return { ok: false, error: 'Apenas o host pode remover bots no lobby.' };
    }

    const target = room.players.get(botId);
    if (!target || !target.isBot) {
      return { ok: false, error: 'Bot não encontrado.' };
    }

    room.players.delete(botId);
    this.emitRoom(room);
    return { ok: true };
  }

  public startGame(socketId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode iniciar a partida.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'A partida já está em andamento.' };
    }

    const activePlayers = Array.from(room.players.values()).filter(
      (p) => p.isBot || p.connected
    );
    if (activePlayers.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: 'É necessário pelo menos 2 jogadores (ou adicione um bot de teste).',
      };
    }

    // Build topic deck: prioritize custom topics, fill rest with fresh random picks from 1,000+ bank
    const customShuffled = shuffle(room.settings.customTopics);
    const lowerCustom = new Set(customShuffled.map((t) => t.toLowerCase()));
    const neededFromBank = Math.max(0, room.settings.totalRounds - customShuffled.length);

    let unseenDefaults = DEFAULT_TOPICS.filter(
      (t) => !lowerCustom.has(t.toLowerCase()) && !room.usedTopics.has(t.toLowerCase())
    );
    if (unseenDefaults.length < neededFromBank) {
      room.usedTopics.clear();
      unseenDefaults = DEFAULT_TOPICS.filter((t) => !lowerCustom.has(t.toLowerCase()));
    }

    const pickedDefaults = shuffle(unseenDefaults).slice(0, neededFromBank);
    const combined = shuffle([...customShuffled, ...pickedDefaults]).slice(
      0,
      room.settings.totalRounds
    );
    for (const t of combined) {
      room.usedTopics.add(t.toLowerCase());
    }
    room.topicQueue = combined;

    // Reset scores & match history
    for (const p of room.players.values()) {
      p.score = 0;
    }
    room.currentRound = 0;
    room.history = [];
    room.awards = [];
    room.currentResult = null;

    this.startNextRoundInternal(room);
    return { ok: true };
  }

  private startNextRoundInternal(room: InternalRoom): void {
    this.clearRoundTimers(room);

    const nextIndex = room.currentRound;
    const topic =
      room.topicQueue[nextIndex] ??
      DEFAULT_TOPICS[Math.floor(Math.random() * DEFAULT_TOPICS.length)];

    room.currentRound = nextIndex + 1;
    room.currentTopic = topic;
    room.currentTopicBaseAppeal = hashTopicAppeal(topic);
    room.phase = 'VOTING';
    room.submissions = new Map();
    room.currentResult = null;
    room.roundEndsAt = Date.now() + room.settings.roundDurationSeconds * 1000;

    this.emitRoom(room);

    // Authoritative server round timeout
    room.roundTimer = setTimeout(() => {
      if (room.phase === 'VOTING') {
        this.resolveRound(room);
      }
    }, room.settings.roundDurationSeconds * 1000 + 250);

    // Schedule realistic staggered bot votes
    const maxBotDelay = Math.min(6200, room.settings.roundDurationSeconds * 550);
    for (const p of room.players.values()) {
      if (!p.isBot) continue;
      const delayMs = 1400 + Math.floor(Math.random() * Math.max(1200, maxBotDelay - 1400));
      const timer = setTimeout(() => {
        room.botTimers.delete(p.id);
        this.submitBotVote(room, p);
      }, delayMs);
      room.botTimers.set(p.id, timer);
    }
  }

  private submitBotVote(room: InternalRoom, bot: InternalPlayer): void {
    if (room.phase !== 'VOTING' || room.submissions.has(bot.id)) return;

    const base = room.currentTopicBaseAppeal;
    const bias = bot.botBias ?? 0;
    const volatility = bot.botVolatility ?? 2;
    const skill = bot.botGuessSkill ?? 0.8;

    const rawRating = base + bias + (Math.random() * 2 - 1) * volatility;
    const rating = clamp(Math.round(rawRating), 1, 10);

    // Bots estimate the room average around base appeal slightly nudged by their own opinion
    const estimatedMean = base * 0.78 + rating * 0.22 + (Math.random() * 2 - 1) * skill * 1.4;
    const guess = roundToOneDecimal(clamp(estimatedMean, 1.0, 10.0));

    room.submissions.set(bot.id, { rating, guess });
    if (!this.checkRoundCompletion(room)) {
      this.emitRoom(room);
    }
  }

  public submitVote(
    socketId: string,
    rawRating: number,
    rawGuess: number
  ): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (room.phase !== 'VOTING') {
      return { ok: false, error: 'A votação desta rodada já foi encerrada.' };
    }
    if (room.submissions.has(player.id)) {
      return { ok: true }; // Idempotent guard
    }

    const rating = Number(rawRating);
    const guess = Number(rawGuess);

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      return { ok: false, error: 'Sua nota pessoal precisa ser um número inteiro de 1 a 10.' };
    }
    if (!Number.isFinite(guess) || guess < 1 || guess > 10) {
      return { ok: false, error: 'Seu palpite da média precisa estar entre 1.0 e 10.0.' };
    }

    room.submissions.set(player.id, {
      rating,
      guess: roundToOneDecimal(guess),
    });

    // If all connected humans have now submitted, speed up any remaining bots so nobody waits
    const connectedHumans = Array.from(room.players.values()).filter(
      (p) => !p.isBot && p.connected
    );
    const allHumansDone = connectedHumans.every((h) => room.submissions.has(h.id));
    if (allHumansDone && room.botTimers.size > 0) {
      for (const [botId, timer] of room.botTimers.entries()) {
        clearTimeout(timer);
        room.botTimers.delete(botId);
        const bot = room.players.get(botId);
        if (bot && !room.submissions.has(bot.id)) {
          const quickDelay = 250 + Math.floor(Math.random() * 450);
          const quickTimer = setTimeout(() => {
            room.botTimers.delete(bot.id);
            this.submitBotVote(room, bot);
          }, quickDelay);
          room.botTimers.set(bot.id, quickTimer);
        }
      }
    }

    if (!this.checkRoundCompletion(room)) {
      this.emitRoom(room);
    }

    return { ok: true };
  }

  private checkRoundCompletion(room: InternalRoom): boolean {
    if (room.phase !== 'VOTING') return false;
    const activePlayers = Array.from(room.players.values()).filter(
      (p) => p.isBot || p.connected
    );
    if (activePlayers.length === 0) return false;
    const allSubmitted = activePlayers.every((p) => room.submissions.has(p.id));
    if (allSubmitted) {
      this.resolveRound(room);
      return true;
    }
    return false;
  }

  private resolveRound(room: InternalRoom): void {
    this.clearRoundTimers(room);

    const submittedRatings: number[] = [];
    for (const sub of room.submissions.values()) {
      submittedRatings.push(sub.rating);
    }

    const exactAverageRaw =
      submittedRatings.length > 0
        ? submittedRatings.reduce((acc, v) => acc + v, 0) / submittedRatings.length
        : 5.0;
    const realAverage = roundToOneDecimal(exactAverageRaw);

    const outcomes: PlayerRoundOutcome[] = [];
    let minDiff = Infinity;
    let maxRatingDeviation = -1;
    let controversialPlayerId: string | null = null;

    for (const p of room.players.values()) {
      const sub = room.submissions.get(p.id);
      if (sub) {
        const diff = roundToOneDecimal(Math.abs(sub.guess - realAverage));
        const pointsEarned = Math.round(Math.max(0, 100 - Math.abs(sub.guess - realAverage) * 20));
        p.score += pointsEarned;

        if (diff < minDiff) {
          minDiff = diff;
        }
        const ratingDev = Math.abs(sub.rating - realAverage);
        if (submittedRatings.length >= 2 && ratingDev > maxRatingDeviation && ratingDev > 0.2) {
          maxRatingDeviation = ratingDev;
          controversialPlayerId = p.id;
        }

        outcomes.push({
          playerId: p.id,
          playerName: p.name,
          avatar: p.avatar,
          color: p.color,
          isBot: p.isBot,
          rating: sub.rating,
          guess: sub.guess,
          pointsEarned,
          diff,
          totalScoreAfter: p.score,
        });
      } else {
        outcomes.push({
          playerId: p.id,
          playerName: p.name,
          avatar: p.avatar,
          color: p.color,
          isBot: p.isBot,
          rating: null,
          guess: null,
          pointsEarned: 0,
          diff: null,
          totalScoreAfter: p.score,
        });
      }
    }

    const bullseyePlayerIds = outcomes
      .filter((o) => o.diff === 0)
      .map((o) => o.playerId);

    const closestPlayerIds =
      Number.isFinite(minDiff)
        ? outcomes.filter((o) => o.diff === minDiff).map((o) => o.playerId)
        : [];

    // Sort outcomes by points earned descending, then rating descending
    outcomes.sort((a, b) => {
      if (b.pointsEarned !== a.pointsEarned) return b.pointsEarned - a.pointsEarned;
      return (b.rating ?? 0) - (a.rating ?? 0);
    });

    const result: RoundResult = {
      roundNumber: room.currentRound,
      topic: room.currentTopic ?? '',
      realAverage,
      exactAverageRaw,
      outcomes,
      bullseyePlayerIds,
      closestPlayerIds,
      controversialPlayerId,
    };

    room.currentResult = result;
    room.history.push(result);
    room.phase = 'REVEAL';
    room.roundEndsAt = null;
    this.emitRoom(room);
  }

  public nextRound(socketId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode avançar a rodada.' };
    }
    if (room.phase !== 'REVEAL') {
      return { ok: false, error: 'A rodada ainda não está na tela de resultados.' };
    }

    if (room.currentRound < room.settings.totalRounds) {
      this.startNextRoundInternal(room);
    } else {
      room.awards = this.computeMatchAwards(room);
      room.phase = 'PODIUM';
      this.emitRoom(room);
    }

    return { ok: true };
  }

  private computeMatchAwards(room: InternalRoom): MatchAward[] {
    const stats = new Map<
      string,
      {
        roundsVoted: number;
        totalGuessDiff: number;
        totalRatingDev: number;
        bullseyes: number;
      }
    >();

    for (const p of room.players.values()) {
      stats.set(p.id, {
        roundsVoted: 0,
        totalGuessDiff: 0,
        totalRatingDev: 0,
        bullseyes: 0,
      });
    }

    for (const round of room.history) {
      for (const outcome of round.outcomes) {
        const st = stats.get(outcome.playerId);
        if (!st || outcome.rating === null || outcome.diff === null) continue;
        st.roundsVoted += 1;
        st.totalGuessDiff += outcome.diff;
        st.totalRatingDev += Math.abs(outcome.rating - round.realAverage);
        if (outcome.diff === 0) st.bullseyes += 1;
      }
    }

    const candidates = Array.from(room.players.values()).filter(
      (p) => (stats.get(p.id)?.roundsVoted ?? 0) > 0
    );
    if (candidates.length === 0) return [];

    const awards: MatchAward[] = [];

    // 1. Sintonia Máxima (lowest average guess error)
    const bestPredictor = [...candidates].sort((a, b) => {
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      return sa.totalGuessDiff / sa.roundsVoted - sb.totalGuessDiff / sb.roundsVoted;
    })[0];

    if (bestPredictor) {
      const st = stats.get(bestPredictor.id)!;
      const avgErr = roundToOneDecimal(st.totalGuessDiff / st.roundsVoted);
      awards.push({
        id: 'mind_reader',
        title: 'Sintonia Máxima',
        subtitle: 'Palpites mais perto da média real',
        playerId: bestPredictor.id,
        playerName: bestPredictor.name,
        avatar: bestPredictor.avatar,
        color: bestPredictor.color,
        statLabel: `Erro médio de ${avgErr.toFixed(1)}`,
      });
    }

    // 2. Mais Polêmico (largest average personal rating deviation from room average)
    const mostControversial = [...candidates].sort((a, b) => {
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      return sb.totalRatingDev / sb.roundsVoted - sa.totalRatingDev / sa.roundsVoted;
    })[0];

    if (mostControversial) {
      const st = stats.get(mostControversial.id)!;
      const avgDev = roundToOneDecimal(st.totalRatingDev / st.roundsVoted);
      awards.push({
        id: 'controversial',
        title: 'Mais Polêmico',
        subtitle: 'Notas mais fora da curva do grupo',
        playerId: mostControversial.id,
        playerName: mostControversial.name,
        avatar: mostControversial.avatar,
        color: mostControversial.color,
        statLabel: `Desvio médio de ${avgDev.toFixed(1)}`,
      });
    }

    // 3. Voz do Consenso (closest personal ratings to group average)
    const voiceOfConsensus = [...candidates].sort((a, b) => {
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      return sa.totalRatingDev / sa.roundsVoted - sb.totalRatingDev / sb.roundsVoted;
    })[0];

    if (voiceOfConsensus) {
      const st = stats.get(voiceOfConsensus.id)!;
      const avgDev = roundToOneDecimal(st.totalRatingDev / st.roundsVoted);
      awards.push({
        id: 'steady_hand',
        title: 'Voz do Consenso',
        subtitle: 'Opinião pessoal mais alinhada à sala',
        playerId: voiceOfConsensus.id,
        playerName: voiceOfConsensus.name,
        avatar: voiceOfConsensus.avatar,
        color: voiceOfConsensus.color,
        statLabel: `Diferença média de ${avgDev.toFixed(1)}`,
      });
    }

    return awards;
  }

  public playAgain(socketId: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (player.id !== room.hostId) {
      return { ok: false, error: 'Apenas o host pode reiniciar para uma nova partida.' };
    }

    this.clearRoundTimers(room);
    room.phase = 'LOBBY';
    room.currentRound = 0;
    room.currentTopic = null;
    room.roundEndsAt = null;
    room.submissions = new Map();
    room.currentResult = null;
    room.history = [];
    room.awards = [];

    // Remove disconnected humans on reset and reset ready states
    for (const [id, p] of room.players.entries()) {
      if (!p.isBot && !p.connected) {
        room.players.delete(id);
        continue;
      }
      p.score = 0;
      p.isReady = p.isBot || p.id === room.hostId;
    }

    this.ensureValidHost(room);
    this.emitRoom(room);
    return { ok: true };
  }

  public sendReaction(socketId: string, rawEmoji: string): ActionResponse {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) return { ok: false, error: 'Sessão não encontrada.' };
    const { room, player } = ctx;

    if (!VALID_REACTIONS.has(rawEmoji)) {
      return { ok: false, error: 'Reação inválida.' };
    }

    const now = Date.now();
    if (player.lastReactionAt && now - player.lastReactionAt < 350) {
      return { ok: true };
    }
    player.lastReactionAt = now;

    const reaction: LiveReaction = {
      id: `rx_${now}_${Math.random().toString(36).slice(2, 6)}`,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      emoji: rawEmoji as ReactionEmoji,
      createdAt: now,
    };

    this.callbacks.onReaction(room.roomId, reaction);
    return { ok: true };
  }

  private getSessionContext(
    socketId: string
  ): { room: InternalRoom; player: InternalPlayer } | null {
    const session = this.socketToSession.get(socketId);
    if (!session) return null;
    const room = this.rooms.get(session.roomId);
    if (!room) return null;
    const player = room.players.get(session.playerId);
    if (!player) return null;
    return { room, player };
  }
}
