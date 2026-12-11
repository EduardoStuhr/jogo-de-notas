import { Award, Crown, Flame, RotateCcw, Scale, Target, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import type { RoomState } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface PodiumScreenProps {
  room: RoomState;
  currentPlayerId: string;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}

export function PodiumScreen({
  room,
  currentPlayerId,
  onPlayAgain,
  onLeaveRoom,
}: PodiumScreenProps) {
  const isHost = room.hostId === currentPlayerId;

  useEffect(() => {
    soundEngine.playPodium();
  }, []);

  const rankedPlayers = useMemo(() => {
    return [...room.players].sort((a, b) => b.score - a.score);
  }, [room.players]);

  const winner = rankedPlayers[0];
  const second = rankedPlayers[1];
  const third = rankedPlayers[2];

  const getAwardIcon = (id: 'mind_reader' | 'controversial' | 'steady_hand') => {
    if (id === 'mind_reader') return <Target className="h-5 w-5 text-[#0E9F6E]" />;
    if (id === 'controversial') return <Flame className="h-5 w-5 text-[#E5382B]" />;
    return <Scale className="h-5 w-5 text-[#1D4ED8]" />;
  };

  return (
    <main className="mx-auto w-full max-w-[1160px] px-4 py-8 sm:px-6 lg:py-10">
      {/* Winner Hero & Visual Podium */}
      <section className="pop-card-lg rounded-2xl bg-[#FFFDF7] p-6 text-center sm:p-10">
        <p className="text-xs font-bold tracking-wide text-[#4A4843] sm:text-sm tabular-nums">
          Fim de partida · {room.history.length} rodadas concluídas · Sala {room.roomId}
        </p>
        <h1 className="font-display mx-auto mt-2 max-w-2xl text-3xl font-extrabold tracking-tight text-[#121212] sm:text-5xl">
          {winner ? `${winner.name} venceu a Batalha!` : 'Partida encerrada!'}
        </h1>

        {/* Top 3 Podium Columns */}
        <div className="mx-auto mt-8 grid max-w-3xl grid-cols-1 items-end gap-4 sm:grid-cols-3">
          {/* 2nd Place */}
          {second && (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.1 }}
              className="order-2 flex flex-col items-center rounded-2xl border-2 border-[#121212] bg-[#FAF6EE] p-5 sm:order-1"
            >
              <span className="font-mono text-sm font-extrabold text-[#4A4843]">2º LUGAR</span>
              <PlayerAvatar avatar={second.avatar} color={second.color} size="lg" className="mt-3" />
              <div className="mt-3 max-w-full truncate font-display text-lg font-extrabold text-[#121212]">
                {second.name}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#121212] tabular-nums">
                {second.score} pts
              </div>
            </motion.div>
          )}

          {/* 1st Place */}
          {winner && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="order-1 flex flex-col items-center rounded-2xl border-2 border-[#121212] bg-[#FACC15] p-6 shadow-[5px_5px_0px_#121212] sm:order-2 sm:py-8"
            >
              <div className="flex items-center gap-1.5 font-mono text-sm font-extrabold text-[#121212]">
                <Crown className="h-5 w-5" />
                <span>1º LUGAR</span>
              </div>
              <PlayerAvatar avatar={winner.avatar} color={winner.color} size="lg" className="mt-3" />
              <div className="mt-3 max-w-full truncate font-display text-2xl font-extrabold text-[#121212]">
                {winner.name}
              </div>
              <div className="mt-1 font-mono text-3xl font-extrabold text-[#121212] tabular-nums">
                {winner.score} pts
              </div>
            </motion.div>
          )}

          {/* 3rd Place */}
          {third && (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.16 }}
              className="order-3 flex flex-col items-center rounded-2xl border-2 border-[#121212] bg-[#FAF6EE] p-5"
            >
              <span className="font-mono text-sm font-extrabold text-[#4A4843]">3º LUGAR</span>
              <PlayerAvatar avatar={third.avatar} color={third.color} size="lg" className="mt-3" />
              <div className="mt-3 max-w-full truncate font-display text-lg font-extrabold text-[#121212]">
                {third.name}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#121212] tabular-nums">
                {third.score} pts
              </div>
            </motion.div>
          )}
        </div>

        {/* Rematch / Exit Actions */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {isHost ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playConfirm();
                onPlayAgain();
              }}
              className="pop-btn flex items-center gap-2 rounded-xl bg-[#E5382B] px-7 py-3.5 text-base font-bold text-white whitespace-nowrap"
            >
              <RotateCcw className="h-5 w-5 shrink-0" />
              <span>Jogar Novamente (Voltar ao Lobby)</span>
            </button>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-[#121212]/35 bg-[#FAF6EE] px-5 py-3 text-sm font-semibold text-[#4A4843]">
              Aguardando o host iniciar uma nova partida no lobby...
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onLeaveRoom();
            }}
            className="pop-btn rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#121212] whitespace-nowrap"
          >
            Sair da Sala
          </button>
        </div>
      </section>

      {/* Special Match Awards */}
      {room.awards.length > 0 && (
        <section className="mt-6">
          <div className="mb-3 flex items-center gap-2">
            <Award className="h-5 w-5 text-[#121212]" />
            <h2 className="font-display text-2xl font-extrabold text-[#121212]">
              Destaques da Partida
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {room.awards.map((award) => (
              <div key={award.id} className="pop-card rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#121212]">
                  {getAwardIcon(award.id)}
                  <span>{award.title}</span>
                </div>
                <p className="mt-1 text-xs text-[#4A4843]">{award.subtitle}</p>
                <div className="mt-4 flex items-center gap-3 border-t-2 border-[#121212]/10 pt-3">
                  <PlayerAvatar avatar={award.avatar} color={award.color} size="md" />
                  <div className="min-w-0">
                    <div className="truncate text-base font-bold text-[#121212]">
                      {award.playerName}
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#4A4843] tabular-nums">
                      {award.statLabel}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Grid: Full Leaderboard & Round History */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="pop-card rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center gap-2 border-b-2 border-[#121212]/10 pb-3">
            <Trophy className="h-5 w-5 text-[#D97706]" />
            <h2 className="font-display text-xl font-extrabold text-[#121212]">
              Classificação Completa
            </h2>
          </div>
          <ol className="mt-4 space-y-2.5">
            {rankedPlayers.map((p, idx) => (
              <li
                key={p.id}
                className={`flex items-center justify-between gap-3 rounded-xl border-2 border-[#121212] px-4 py-2.5 ${
                  p.id === currentPlayerId ? 'bg-[#FFF9DB]' : 'bg-[#FAF6EE]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 font-mono text-sm font-extrabold text-[#121212] tabular-nums">
                    #{idx + 1}
                  </span>
                  <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" />
                  <span className="truncate text-sm font-bold text-[#121212]">{p.name}</span>
                </div>
                <span className="font-mono text-base font-extrabold text-[#121212] tabular-nums shrink-0">
                  {p.score} pts
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="pop-card rounded-2xl p-6 lg:col-span-6">
          <div className="border-b-2 border-[#121212]/10 pb-3">
            <h2 className="font-display text-xl font-extrabold text-[#121212]">
              Resumo dos Temas Jogados
            </h2>
          </div>
          <ol className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {room.history.map((round) => (
              <li
                key={round.roundNumber}
                className="flex items-center justify-between gap-4 rounded-xl border-2 border-[#121212]/20 bg-[#FAF6EE] px-4 py-2.5"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-[#4A4843] tabular-nums">
                    Rodada {round.roundNumber}
                  </div>
                  <div className="truncate text-sm font-semibold text-[#121212]">
                    {round.topic}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-semibold text-[#4A4843]">Média</div>
                  <div className="font-mono text-lg font-extrabold text-[#1D4ED8] tabular-nums">
                    {round.realAverage.toFixed(1)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
