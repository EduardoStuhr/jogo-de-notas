import {
  Bot,
  Check,
  Copy,
  Crown,
  Play,
  Plus,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DEFAULT_TOPICS } from '../shared/topics';
import type { RoomState } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyScreenProps {
  room: RoomState;
  currentPlayerId: string;
  errorMessage: string | null;
  onToggleReady: () => void;
  onUpdateSettings: (settings: {
    totalRounds?: 5 | 8 | 10;
    roundDurationSeconds?: 15 | 20 | 30;
  }) => void;
  onAddCustomTopic: (topic: string) => void;
  onRemoveCustomTopic: (index: number) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
}

export function LobbyScreen({
  room,
  currentPlayerId,
  errorMessage,
  onToggleReady,
  onUpdateSettings,
  onAddCustomTopic,
  onRemoveCustomTopic,
  onAddBot,
  onRemoveBot,
  onStartGame,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState('');

  const me = room.players.find((p) => p.id === currentPlayerId);
  const isHost = room.hostId === currentPlayerId;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/room/${room.roomId}`
      : `/room/${room.roomId}`;

  const activePlayers = room.players.filter((p) => p.isBot || p.connected);
  const readyCount = activePlayers.filter((p) => p.isReady).length;
  const canStart = isHost && activePlayers.length >= 2;
  const allReady = activePlayers.length >= 2 && readyCount === activePlayers.length;

  const handleCopyLink = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback copy via temporary textarea
      const input = document.createElement('textarea');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleTopicSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customTopicInput.trim();
    if (cleaned.length < 3) return;
    soundEngine.playClick();
    onAddCustomTopic(cleaned);
    setCustomTopicInput('');
  };

  return (
    <main className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 lg:py-8">
      {/* Room Invite Strip */}
      <section className="pop-card-lg rounded-2xl bg-[#FACC15] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wide text-[#121212]/80">
              Link da sala · Compartilhe com os amigos
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-mono text-3xl font-bold tracking-wider text-[#121212] sm:text-4xl tabular-nums">
                {room.roomId}
              </h1>
              <span className="truncate font-mono text-xs font-medium text-[#121212]/80 sm:text-sm max-w-[260px] sm:max-w-[420px]">
                {shareUrl}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="pop-btn flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#121212] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#0E9F6E]" />
                  <span>Link copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copiar Link da Sala</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 rounded-xl border-2 border-[#121212] bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* Main Two-Column Lobby Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Players Roster */}
        <section className="pop-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#121212]/10 pb-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#121212]">
                  Jogadores na Sala
                </h2>
                <p className="mt-0.5 text-sm text-[#4A4843] tabular-nums">
                  {room.players.length} / 10 conectados · {readyCount} prontos · Mínimo de 2 para começar
                </p>
              </div>

              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onAddBot();
                  }}
                  disabled={room.players.length >= 10}
                  className="pop-btn flex items-center gap-2 rounded-lg bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold text-[#121212] whitespace-nowrap shrink-0"
                >
                  <Bot className="h-4 w-4" />
                  <span>Adicionar Bot</span>
                </button>
              )}
            </div>

            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {room.players.map((p) => {
                const isMe = p.id === currentPlayerId;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border-2 border-[#121212] p-3 ${
                      isMe ? 'bg-[#FFF9DB]' : 'bg-[#FAF6EE]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar avatar={p.avatar} color={p.color} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#121212]">
                            {p.name}
                          </span>
                          {isMe && (
                            <span className="text-xs font-semibold text-[#4A4843]">(você)</span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#4A4843]">
                          {p.isHost && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#121212]">
                              <Crown className="h-3.5 w-3.5 text-[#D97706]" />
                              Host
                            </span>
                          )}
                          {p.isBot && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8]">
                              <Bot className="h-3.5 w-3.5" />
                              Bot de teste
                            </span>
                          )}
                          {!p.isHost && !p.isBot && (
                            <span
                              className={
                                p.isReady
                                  ? 'font-semibold text-[#0E9F6E]'
                                  : 'font-medium text-[#4A4843]'
                              }
                            >
                              {!p.connected
                                ? 'Reconectando...'
                                : p.isReady
                                  ? 'Pronto'
                                  : 'Aguardando'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.isReady && (
                        <span
                          title="Pronto"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#121212] bg-[#D1FAE5] text-[#065F46]"
                        >
                          <Check className="h-4 w-4 stroke-[2.5]" />
                        </span>
                      )}
                      {isHost && p.isBot && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onRemoveBot(p.id);
                          }}
                          title={`Remover ${p.name}`}
                          aria-label={`Remover ${p.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#121212] bg-white text-[#E5382B] hover:bg-[#FEE2E2]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}

              {room.players.length < 2 && (
                <li className="flex items-center gap-3 rounded-xl border-2 border-dashed border-[#121212]/35 bg-white p-3 text-sm text-[#4A4843]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-[#121212]/30">
                    <Users className="h-5 w-5 text-[#4A4843]" />
                  </div>
                  <div className="leading-snug">
                    <div className="font-bold text-[#121212]">Esperando mais jogadores</div>
                    <div className="text-xs">Envie o link acima ou adicione um bot para testar</div>
                  </div>
                </li>
              )}
            </ul>
          </div>

          {/* Ready / Start CTA Footer */}
          <div className="mt-6 border-t-2 border-[#121212]/10 pt-5">
            {isHost ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[#4A4843]">
                  {activePlayers.length < 2
                    ? 'Convide pelo menos mais 1 pessoa ou clique em "Adicionar Bot".'
                    : allReady
                      ? 'Todos prontos! Pode disparar a primeira rodada.'
                      : `${readyCount} de ${activePlayers.length} marcados como prontos — você já pode iniciar quando quiser.`}
                </p>
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => {
                    soundEngine.playConfirm();
                    onStartGame();
                  }}
                  className="pop-btn flex items-center justify-center gap-2 rounded-xl bg-[#E5382B] px-7 py-3.5 text-base font-bold text-white whitespace-nowrap shrink-0"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Iniciar Partida</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[#4A4843]">
                  Avise o host quando estiver pronto para começar.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onToggleReady();
                  }}
                  className={`pop-btn flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-bold whitespace-nowrap shrink-0 ${
                    me?.isReady
                      ? 'bg-[#0E9F6E] text-white'
                      : 'bg-[#FACC15] text-[#121212]'
                  }`}
                >
                  <UserCheck className="h-5 w-5" />
                  <span>{me?.isReady ? 'Estou Pronto!' : 'Marcar como Pronto'}</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Right: Host Settings & Custom Topics */}
        <section className="pop-card flex flex-col gap-6 rounded-2xl p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-extrabold text-[#121212]">
                Regras da Partida
              </h2>
              <span className="text-xs font-semibold text-[#4A4843]">
                {isHost ? 'Controle do Host' : 'Definido pelo Host'}
              </span>
            </div>

            {/* Rounds Selector */}
            <div className="mt-5">
              <span className="block text-sm font-bold text-[#121212]">
                Número de rodadas
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([5, 8, 10] as const).map((count) => {
                  const active = room.settings.totalRounds === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playClick();
                        onUpdateSettings({ totalRounds: count });
                      }}
                      className={`rounded-lg border-2 border-[#121212] px-3 py-2.5 font-mono text-sm font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#121212] text-white'
                          : 'bg-[#FAF6EE] text-[#121212] hover:bg-[#F1EAE0]'
                      } ${!isHost ? 'cursor-default opacity-85' : ''}`}
                    >
                      {count} rodadas
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timer Selector */}
            <div className="mt-5">
              <span className="block text-sm font-bold text-[#121212]">
                Tempo por rodada
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([15, 20, 30] as const).map((secs) => {
                  const active = room.settings.roundDurationSeconds === secs;
                  return (
                    <button
                      key={secs}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playClick();
                        onUpdateSettings({ roundDurationSeconds: secs });
                      }}
                      className={`rounded-lg border-2 border-[#121212] px-3 py-2.5 font-mono text-sm font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-[#FAF6EE] text-[#121212] hover:bg-[#F1EAE0]'
                      } ${!isHost ? 'cursor-default opacity-85' : ''}`}
                    >
                      {secs}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Custom Topics Section */}
          <div className="border-t-2 border-[#121212]/10 pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#121212]">
                Temas Personalizados
              </h3>
              <span className="font-mono text-xs text-[#4A4843] tabular-nums">
                {room.settings.customTopics.length} criados ·{' '}
                {DEFAULT_TOPICS.length.toLocaleString('pt-BR')} aleatórios no banco
              </span>
            </div>
            <p className="mt-1 text-xs text-[#4A4843]">
              Os temas criados aqui entram com prioridade e se misturam aleatoriamente com o banco
              do jogo.
            </p>

            {isHost && (
              <form onSubmit={handleTopicSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={customTopicInput}
                  onChange={(e) => setCustomTopicInput(e.target.value)}
                  maxLength={100}
                  placeholder="Ex.: Café gelado no inverno"
                  className="min-w-0 flex-1 rounded-lg border-2 border-[#121212] bg-[#FFFDF7] px-3 py-2 text-sm font-medium text-[#121212] placeholder:text-[#4A4843]/70 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
                />
                <button
                  type="submit"
                  disabled={customTopicInput.trim().length < 3}
                  className="pop-btn inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 py-2 text-sm font-bold text-[#121212] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Adicionar</span>
                </button>
              </form>
            )}

            {room.settings.customTopics.length > 0 ? (
              <ul className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
                {room.settings.customTopics.map((topic, idx) => (
                  <li
                    key={`${topic}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#121212]/20 bg-[#FAF6EE] px-3 py-2 text-sm"
                  >
                    <span className="truncate font-medium text-[#121212]">{topic}</span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onRemoveCustomTopic(idx);
                        }}
                        aria-label={`Remover tema ${topic}`}
                        className="shrink-0 text-[#4A4843] hover:text-[#E5382B]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-lg border border-dashed border-[#121212]/25 bg-[#FAF6EE] px-3 py-2.5 text-xs text-[#4A4843]">
                Nenhum tema personalizado ainda. Cada partida sorteia rodadas inéditas entre os{' '}
                {DEFAULT_TOPICS.length.toLocaleString('pt-BR')} temas aleatórios do banco sem
                repetir.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
