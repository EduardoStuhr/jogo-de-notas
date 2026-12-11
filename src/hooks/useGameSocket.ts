import { useCallback, useEffect, useRef, useState } from 'react';
import { NotesSocket } from './NotesSocket';
import { io, type Socket } from 'socket.io-client';
import { COLOR_OPTIONS } from '../shared/topics';
import type {
  ActionResponse,
  AvatarId,
  LiveReaction,
  ReactionEmoji,
  RoomState,
} from '../shared/types';
import { soundEngine } from '../utils/sound';

const PROFILE_STORAGE_KEY = 'batalha_notas_profile_v1';
const PLAYER_ID_SESSION_KEY = 'batalha_notas_player_id_v1';

interface StoredProfile {
  name: string;
  avatar: AvatarId;
  color: string;
}

function getOrCreatePlayerId(): string {
  try {
    const existing = sessionStorage.getItem(PLAYER_ID_SESSION_KEY);
    if (existing) return existing;
    const created = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(PLAYER_ID_SESSION_KEY, created);
    return created;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function loadStoredProfile(): StoredProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredProfile>;
      if (parsed.name && parsed.avatar && parsed.color) {
        return {
          name: parsed.name,
          avatar: parsed.avatar,
          color: parsed.color,
        };
      }
    }
  } catch {
    // ignore storage read errors
  }
  return {
    name: '',
    avatar: 'star',
    color: COLOR_OPTIONS[0].hex,
  };
}

function saveStoredProfile(profile: StoredProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage write errors
  }
}

function extractRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9_-]+)/i);
  return match ? match[1].toUpperCase() : null;
}

export function useGameSocket() {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [storedProfile, setStoredProfile] = useState<StoredProfile>(() => loadStoredProfile());
  const [urlRoomCode, setUrlRoomCode] = useState<string | null>(() => extractRoomCodeFromUrl());
  const [room, setRoom] = useState<RoomState | null>(null);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const socketRef = useRef<Socket | NotesSocket | null>(null);
  const activeJoinRef = useRef<{ roomId: string; profile: StoredProfile } | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setUrlRoomCode(extractRoomCodeFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const socket = import.meta.env.PROD ? new NotesSocket() : io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
    });
    socketRef.current = socket;
    if(socket instanceof NotesSocket) socket.on('expired', (error:string)=>{
      activeJoinRef.current=null;
      setRoom(null);
      setErrorMessage(error);
    });

    socket.on('connect', () => {
      // Automatically resync if the client was already inside a room
      const active = activeJoinRef.current;
      if (active) {
        socket.emit('room:join', {
          roomId: active.roomId,
          profile: {
            playerId,
            ...active.profile,
          },
        });
      }
    });

    socket.on('room:state', (nextState: RoomState) => {
      setRoom(nextState);
      setErrorMessage(null);
    });

    socket.on('room:reaction', (rx: LiveReaction) => {
      soundEngine.playReaction();
      setReactions((prev) => [...prev.slice(-5), rx]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== rx.id));
      }, 3200);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playerId]);

  const emitAction = useCallback(
    <T extends object | undefined>(event: string, payload?: T) => {
      return new Promise<ActionResponse>((resolve) => {
        const socket = socketRef.current;
        if (!socket) {
          resolve({ ok: false, error: 'Conexão com o servidor indisponível.' });
          return;
        }
        if (payload === undefined) {
          socket.emit(event, (res: ActionResponse) => resolve(res ?? { ok: true }));
        } else {
          socket.emit(event, payload, (res: ActionResponse) => resolve(res ?? { ok: true }));
        }
      });
    },
    []
  );

  const createRoom = useCallback(
    async (name: string, avatar: AvatarId, color: string) => {
      setIsBusy(true);
      setErrorMessage(null);
      const profile: StoredProfile = { name, avatar, color };
      setStoredProfile(profile);
      saveStoredProfile(profile);

      const res = await emitAction('room:create', { playerId, ...profile });
      setIsBusy(false);

      if (!res.ok || !res.roomId) {
        setErrorMessage(res.error ?? 'Não foi possível criar a sala.');
        return;
      }

      activeJoinRef.current = { roomId: res.roomId, profile };
      window.history.pushState({}, '', `/room/${res.roomId}`);
      setUrlRoomCode(res.roomId);
    },
    [emitAction, playerId]
  );

  const joinRoom = useCallback(
    async (roomId: string, name: string, avatar: AvatarId, color: string) => {
      setIsBusy(true);
      setErrorMessage(null);
      const cleanRoom = roomId.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const profile: StoredProfile = { name, avatar, color };
      setStoredProfile(profile);
      saveStoredProfile(profile);

      const res = await emitAction('room:join', {
        roomId: cleanRoom,
        profile: { playerId, ...profile },
      });
      setIsBusy(false);

      if (!res.ok || !res.roomId) {
        setErrorMessage(res.error ?? 'Não foi possível entrar na sala.');
        return;
      }

      activeJoinRef.current = { roomId: res.roomId, profile };
      if (window.location.pathname !== `/room/${res.roomId}`) {
        window.history.pushState({}, '', `/room/${res.roomId}`);
      }
      setUrlRoomCode(res.roomId);
    },
    [emitAction, playerId]
  );

  const leaveRoom = useCallback(async () => {
    await emitAction('room:leave');
    activeJoinRef.current = null;
    setRoom(null);
    setReactions([]);
    setErrorMessage(null);
    window.history.pushState({}, '', '/');
    setUrlRoomCode(null);
  }, [emitAction]);

  const clearUrlRoomCode = useCallback(() => {
    window.history.pushState({}, '', '/');
    setUrlRoomCode(null);
    setErrorMessage(null);
  }, []);

  const toggleReady = useCallback(async () => {
    const res = await emitAction('player:ready');
    if (!res.ok && res.error) setErrorMessage(res.error);
  }, [emitAction]);

  const updateSettings = useCallback(
    async (settings: { totalRounds?: 5 | 8 | 10; roundDurationSeconds?: 15 | 20 | 30 }) => {
      const res = await emitAction('room:updateSettings', settings);
      if (!res.ok && res.error) setErrorMessage(res.error);
    },
    [emitAction]
  );

  const addCustomTopic = useCallback(
    async (topic: string) => {
      const res = await emitAction('room:addCustomTopic', { topic });
      if (!res.ok && res.error) setErrorMessage(res.error);
    },
    [emitAction]
  );

  const removeCustomTopic = useCallback(
    async (index: number) => {
      const res = await emitAction('room:removeCustomTopic', { index });
      if (!res.ok && res.error) setErrorMessage(res.error);
    },
    [emitAction]
  );

  const addBot = useCallback(async () => {
    const res = await emitAction('room:addBot');
    if (!res.ok && res.error) setErrorMessage(res.error);
  }, [emitAction]);

  const removeBot = useCallback(
    async (botId: string) => {
      const res = await emitAction('room:removeBot', { botId });
      if (!res.ok && res.error) setErrorMessage(res.error);
    },
    [emitAction]
  );

  const startGame = useCallback(async () => {
    const res = await emitAction('game:start');
    if (!res.ok && res.error) setErrorMessage(res.error);
  }, [emitAction]);

  const submitVote = useCallback(
    async (rating: number, guess: number) => {
      const res = await emitAction('round:submit', { rating, guess });
      if (!res.ok && res.error) setErrorMessage(res.error);
    },
    [emitAction]
  );

  const nextRound = useCallback(async () => {
    const res = await emitAction('game:nextRound');
    if (!res.ok && res.error) setErrorMessage(res.error);
  }, [emitAction]);

  const playAgain = useCallback(async () => {
    const res = await emitAction('game:playAgain');
    if (!res.ok && res.error) setErrorMessage(res.error);
  }, [emitAction]);

  const sendReaction = useCallback(
    async (emoji: ReactionEmoji) => {
      await emitAction('round:react', { emoji });
    },
    [emitAction]
  );

  return {
    playerId,
    storedProfile,
    urlRoomCode,
    room,
    reactions,
    isBusy,
    errorMessage,
    createRoom,
    joinRoom,
    leaveRoom,
    clearUrlRoomCode,
    toggleReady,
    updateSettings,
    addCustomTopic,
    removeCustomTopic,
    addBot,
    removeBot,
    startGame,
    submitVote,
    nextRound,
    playAgain,
    sendReaction,
  };
}
