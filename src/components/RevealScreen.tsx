import { ArrowRight, Flame, Target, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { REACTION_EMOJIS } from '../shared/topics';
import type { LiveReaction, ReactionEmoji, RoomState } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface RevealScreenProps {
  room: RoomState;
  currentPlayerId: string;
  reactions: LiveReaction[];
  onSendReaction: (emoji: ReactionEmoji) => void;
  onNextRound: () => void;
}

export function RevealScreen({
  room,
  currentPlayerId,
  reactions,
  onSendReaction,
  onNextRound,
}: RevealScreenProps) {
  const result = room.currentResult;
  const isHost = room.hostId === currentPlayerId;
  const isLastRound = room.currentRound >= room.totalRounds;

  // Animated count-up for realAverage
  const [displayedAverage, setDisplayedAverage] = useState<number>(1.0);

  useEffect(() => {
    if (!result) return;
    const target = result.realAverage;
    const durationMs = 700;
    const start = performance.now();
    let rafId = 0;

    if (result.bullseyePlayerIds.length > 0) {
      soundEngine.playBullseye();
    } else {
      soundEngine.playReveal();
    }

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = 1 + (target - 1) * eased;
      setDisplayedAverage(Math.round(current * 10) / 10);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayedAverage(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [result]);

  const rankedPlayers = useMemo(() => {
    return [...room.players].sort((a, b) => b.score - a.score);
  }, [room.players]);

  const pointsThisRoundById = useMemo(() => {
    const map = new Map<string, number>();
    if (result) {
      for (const o of result.outcomes) {
        map.set(o.playerId, o.pointsEarned);
      }
    }
    return map;
  }, [result]);

  if (!result) return null;

  const topGuessOutcomes = result.outcomes.filter((o) =>
    result.bullseyePlayerIds.length > 0
      ? result.bullseyePlayerIds.includes(o.playerId)
      : result.closestPlayerIds.includes(o.playerId)
  );
  const controversialOutcome = result.controversialPlayerId
    ? result.outcomes.find((o) => o.playerId === result.controversialPlayerId) ?? null
    : null;

  const avgPercent = ((result.realAverage - 1) / 9) * 100;

  return (
    <main className="relative mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 lg:py-8">
      {/* Live Floating Reaction Stream */}
      <div
        className="pointer-events-none fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2 sm:right-8"
        aria-live="off"
      >
        <AnimatePresence>
          {reactions.map((rx) => (
            <motion.div
              key={rx.id}
              initial={{ opacity: 0, y: 20, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -24, scale: 0.9 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-2 rounded-xl border-2 border-[#121212] bg-white px-3.5 py-2 shadow-[3px_3px_0px_#121212]"
            >
              <span className="text-xl leading-none">{rx.emoji}</span>
              <span className="text-xs font-bold text-[#121212]">{rx.playerName}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Top Section: Animated Average Reveal + Round Highlights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Dominant Focal Anchor: Real Average Card */}
        <section className="pop-card-lg flex flex-col justify-between rounded-2xl bg-[#FACC15] p-6 sm:p-7 lg:col-span-5">
          <div>
            <p className="text-xs font-bold text-[#121212]/80 tabular-nums">
              Resultado da Rodada {result.roundNumber} / {room.totalRounds}
            </p>
            <h1 className="font-display mt-2 text-2xl font-extrabold leading-tight text-[#121212] sm:text-3xl">
              “{result.topic}”
            </h1>
          </div>

          <div className="mt-6 flex items-end justify-between border-t-2 border-[#121212]/20 pt-5">
            <div>
              <div className="text-sm font-bold text-[#121212]">Média Real da Sala</div>
              <div className="text-xs font-medium text-[#121212]/75 tabular-nums">
                Exata: {result.exactAverageRaw.toFixed(2)} · Base de pontuação: {result.realAverage.toFixed(1)}
              </div>
            </div>
            <div className="font-mono text-6xl font-extrabold leading-none tracking-tight text-[#121212] tabular-nums sm:text-7xl">
              {displayedAverage.toFixed(1)}
            </div>
          </div>
        </section>

        {/* Round Highlights & Quick Reactions */}
        <section className="flex flex-col justify-between gap-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Highlight 1: Bullseye / Closest */}
            <div className="pop-card rounded-2xl p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0E9F6E]">
                <Target className="h-4 w-4 shrink-0" />
                <span>
                  {result.bullseyePlayerIds.length > 0
                    ? 'Na Mosca! (100 pts)'
                    : 'Palpite Mais Preciso'}
                </span>
              </div>
              {topGuessOutcomes.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {topGuessOutcomes.slice(0, 2).map((o) => (
                    <div key={o.playerId} className="flex items-center gap-3">
                      <PlayerAvatar avatar={o.avatar} color={o.color} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#121212]">
                          {o.playerName}
                        </div>
                        <div className="font-mono text-xs font-semibold text-[#4A4843] tabular-nums">
                          Palpite {o.guess?.toFixed(1)} · +{o.pointsEarned} pts
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#4A4843]">Nenhum palpite registrado nesta rodada.</p>
              )}
            </div>

            {/* Highlight 2: Controversial Opinion */}
            <div className="pop-card rounded-2xl p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#E5382B]">
                <Flame className="h-4 w-4 shrink-0" />
                <span>Opinião Mais Polêmica</span>
              </div>
              {controversialOutcome ? (
                <div className="mt-3 flex items-center gap-3">
                  <PlayerAvatar
                    avatar={controversialOutcome.avatar}
                    color={controversialOutcome.color}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#121212]">
                      {controversialOutcome.playerName}
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#4A4843] tabular-nums">
                      Deu nota {controversialOutcome.rating} (média {result.realAverage.toFixed(1)})
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#4A4843]">
                  Consenso total na sala — ninguém destoou da média!
                </p>
              )}
            </div>
          </div>

          {/* Quick Reactions Bar */}
          <div className="pop-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
            <span className="text-sm font-bold text-[#121212]">
              Reagir ao resultado
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {REACTION_EMOJIS.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  onClick={() => {
                    soundEngine.playReaction();
                    onSendReaction(item.emoji);
                  }}
                  title={item.label}
                  aria-label={`Reagir com ${item.label}`}
                  className="pop-btn inline-flex items-center gap-1.5 rounded-lg bg-[#FAF6EE] px-3 py-1.5 text-sm font-bold text-[#121212] whitespace-nowrap"
                >
                  <span className="text-base leading-none">{item.emoji}</span>
                  <span className="hidden sm:inline text-xs">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Main Comparison Grid: Bar Chart of Ratings + Overall Leaderboard */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Individual Ratings Bar Chart vs Real Average */}
        <section className="pop-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#121212]/10 pb-4">
            <h2 className="font-display text-xl font-extrabold text-[#121212]">
              Notas da Sala e Palpites
            </h2>
            <span className="font-mono text-xs font-semibold text-[#4A4843] tabular-nums">
              Linha pontilhada = Média {result.realAverage.toFixed(1)}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {result.outcomes.map((o, idx) => {
              const isMe = o.playerId === currentPlayerId;
              const isControversial = o.playerId === result.controversialPlayerId;
              const isBullseye = result.bullseyePlayerIds.includes(o.playerId);
              const barWidth = o.rating !== null ? ((o.rating - 1) / 9) * 100 : 0;

              return (
                <motion.div
                  key={o.playerId}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  className={`rounded-xl border-2 border-[#121212] p-3.5 ${
                    isMe ? 'bg-[#FFF9DB]' : 'bg-[#FAF6EE]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar avatar={o.avatar} color={o.color} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#121212]">
                            {o.playerName}
                          </span>
                          {isBullseye && (
                            <span className="text-xs font-bold text-[#0E9F6E]">· Na mosca!</span>
                          )}
                          {isControversial && (
                            <span className="text-xs font-bold text-[#E5382B]">· Polêmico</span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-[#4A4843] tabular-nums">
                          {o.rating !== null && o.guess !== null ? (
                            <>
                              Nota <strong className="text-[#121212]">{o.rating}</strong> · Palpite{' '}
                              <strong className="text-[#1D4ED8]">{o.guess.toFixed(1)}</strong> ·
                              Erro {o.diff?.toFixed(1)}
                            </>
                          ) : (
                            'Não enviou a tempo'
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="font-mono text-base font-extrabold text-[#0E9F6E] tabular-nums shrink-0">
                      +{o.pointsEarned} pts
                    </div>
                  </div>

                  {/* Horizontal 1-10 Scale Bar with Average Reference Line */}
                  {o.rating !== null && (
                    <div className="relative mt-3 h-4 w-full rounded-md border-2 border-[#121212] bg-white">
                      <div
                        className="h-full rounded-l-[3px]"
                        style={{
                          width: `${Math.max(4, barWidth)}%`,
                          backgroundColor: o.color,
                        }}
                      />
                      {/* Real Average vertical marker */}
                      <div
                        className="absolute -top-1 -bottom-1 w-0.5 bg-[#121212]"
                        style={{ left: `${avgPercent}%` }}
                        title={`Média Real: ${result.realAverage.toFixed(1)}`}
                      />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Right: Overall Leaderboard */}
        <section className="pop-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#121212]/10 pb-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#D97706]" />
                <h2 className="font-display text-xl font-extrabold text-[#121212]">
                  Ranking Geral
                </h2>
              </div>
              <span className="font-mono text-xs text-[#4A4843] tabular-nums">
                Após rodada {result.roundNumber}
              </span>
            </div>

            <ol className="mt-4 space-y-2.5">
              {rankedPlayers.map((p, index) => {
                const delta = pointsThisRoundById.get(p.id) ?? 0;
                const isMe = p.id === currentPlayerId;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border-2 border-[#121212] px-3.5 py-2.5 ${
                      index === 0
                        ? 'bg-[#FACC15]/35'
                        : isMe
                          ? 'bg-[#FFF9DB]'
                          : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 font-mono text-sm font-extrabold text-[#121212] tabular-nums shrink-0">
                        #{index + 1}
                      </span>
                      <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#121212]">
                          {p.name}
                        </div>
                        <div className="font-mono text-xs font-semibold text-[#0E9F6E] tabular-nums">
                          +{delta} nesta rodada
                        </div>
                      </div>
                    </div>

                    <div className="font-mono text-lg font-extrabold text-[#121212] tabular-nums shrink-0">
                      {p.score}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Advance Control */}
          <div className="mt-6 border-t-2 border-[#121212]/10 pt-5">
            {isHost ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playConfirm();
                  onNextRound();
                }}
                className="pop-btn flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5382B] px-6 py-4 text-base font-bold text-white whitespace-nowrap"
              >
                <span>{isLastRound ? 'Ver Pódio Final' : 'Próxima Rodada'}</span>
                <ArrowRight className="h-5 w-5 shrink-0" />
              </button>
            ) : (
              <div className="rounded-xl border-2 border-dashed border-[#121212]/30 bg-[#FAF6EE] px-4 py-3.5 text-center text-sm font-semibold text-[#4A4843]">
                Aguardando o host avançar para {isLastRound ? 'o pódio final' : 'a próxima rodada'}...
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
