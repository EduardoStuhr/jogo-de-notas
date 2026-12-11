import { Check, Clock, Send } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoomState } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface VotingScreenProps {
  room: RoomState;
  currentPlayerId: string;
  onSubmitVote: (rating: number, guess: number) => void;
}

function getRatingLabel(rating: number): string {
  if (rating <= 2) return 'Detesto completamente';
  if (rating <= 4) return 'Passo longe';
  if (rating <= 6) return 'Tanto faz / neutro';
  if (rating <= 8) return 'Curto bastante';
  return 'Amo demais!';
}

export function VotingScreen({
  room,
  currentPlayerId,
  onSubmitVote,
}: VotingScreenProps) {
  const [rating, setRating] = useState<number>(6);
  const [guess, setGuess] = useState<number>(5.5);
  const [submittedValues, setSubmittedValues] = useState<{
    rating: number;
    guess: number;
  } | null>(null);

  // Sync clock offset once per round state update
  const skewRef = useRef<number>(0);
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    skewRef.current = room.serverNow - Date.now();
  }, [room.serverNow]);

  // Reset local inputs when round number changes
  useEffect(() => {
    setRating(6);
    setGuess(5.5);
    setSubmittedValues(null);
    lastTickSecRef.current = null;
  }, [room.currentRound]);

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    room.roundEndsAt ? Math.max(0, room.roundEndsAt - room.serverNow) : room.settings.roundDurationSeconds * 1000
  );

  useEffect(() => {
    if (!room.roundEndsAt) return;
    const updateClock = () => {
      const estimatedServerNow = Date.now() + skewRef.current;
      const left = Math.max(0, (room.roundEndsAt ?? 0) - estimatedServerNow);
      setRemainingMs(left);

      const secCeil = Math.ceil(left / 1000);
      if (secCeil > 0 && secCeil <= 5 && secCeil !== lastTickSecRef.current) {
        lastTickSecRef.current = secCeil;
        soundEngine.playCountdownTick(secCeil <= 3);
      }
    };

    updateClock();
    const id = window.setInterval(updateClock, 100);
    return () => window.clearInterval(id);
  }, [room.roundEndsAt]);

  const me = room.players.find((p) => p.id === currentPlayerId);
  const hasSubmitted = Boolean(me?.hasSubmitted || submittedValues);

  const activePlayers = useMemo(
    () => room.players.filter((p) => p.isBot || p.connected),
    [room.players]
  );
  const submittedCount = activePlayers.filter((p) => p.hasSubmitted).length;

  const totalDurationMs = room.settings.roundDurationSeconds * 1000;
  const timeRatio = Math.max(0, Math.min(1, remainingMs / totalDurationMs));
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const isUrgent = secondsLeft <= 5;

  const adjustGuess = (delta: number) => {
    soundEngine.playClick();
    setGuess((prev) => {
      const next = Math.round(Math.min(10, Math.max(1, prev + delta)) * 10) / 10;
      return next;
    });
  };

  const handleConfirm = () => {
    if (hasSubmitted) return;
    soundEngine.playConfirm();
    setSubmittedValues({ rating, guess });
    onSubmitVote(rating, guess);
  };

  return (
    <main className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:py-8">
      {/* Top Round HUD: Progress + Submissions + Visual Countdown */}
      <section className="pop-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="font-mono text-sm font-bold text-[#121212] sm:text-base tabular-nums">
              Rodada {room.currentRound} / {room.totalRounds}
            </span>
            <span className="text-xs font-medium text-[#4A4843] sm:text-sm tabular-nums">
              · {submittedCount} de {activePlayers.length} confirmaram
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-lg border-2 border-[#121212] px-3.5 py-1.5 font-mono text-lg font-bold tabular-nums transition-colors ${
              isUrgent ? 'bg-[#E5382B] text-white' : 'bg-[#FACC15] text-[#121212]'
            }`}
            aria-live="polite"
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span>{secondsLeft}s</span>
          </div>
        </div>

        {/* Visual Countdown Bar */}
        <div className="mt-3 h-3 w-full overflow-hidden rounded-md border-2 border-[#121212] bg-[#F1EAE0]">
          <div
            className={`h-full transition-colors ${
              isUrgent ? 'bg-[#E5382B]' : 'bg-[#121212]'
            }`}
            style={{
              width: `${timeRatio * 100}%`,
              transition: 'width 100ms linear',
            }}
          />
        </div>
      </section>

      {/* Center Focal Anchor: Round Topic Card */}
      <motion.section
        key={room.currentRound}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="pop-card-lg mt-6 rounded-2xl bg-[#FFFDF7] px-6 py-8 text-center sm:px-10 sm:py-10"
      >
        <p className="text-xs font-bold tracking-wide text-[#4A4843] sm:text-sm">
          Tema da rodada · Avalie de 1 a 10 e preveja a média da sala
        </p>
        <h1 className="font-display mx-auto mt-3 max-w-3xl text-3xl font-extrabold leading-[1.12] tracking-tight text-[#121212] sm:text-5xl">
          “{room.currentTopic}”
        </h1>
      </motion.section>

      {/* Player Controls or Locked Confirmation View */}
      {!hasSubmitted ? (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Control 1: Personal Rating (1 to 10) */}
            <section className="pop-card flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-[#121212]">
                      1. Sua Nota Pessoal
                    </h2>
                    <p className="mt-0.5 text-sm text-[#4A4843]">
                      O quanto você gosta ou apoia esse tema?
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-4xl font-bold leading-none text-[#E5382B] tabular-nums">
                      {rating}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#4A4843]">
                      {getRatingLabel(rating)}
                    </div>
                  </div>
                </div>

                {/* 1-10 Tactile Grid */}
                <div
                  className="mt-5 grid grid-cols-5 gap-2"
                  role="radiogroup"
                  aria-label="Sua nota pessoal de 1 a 10"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                    const selected = rating === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          soundEngine.playClick();
                          setRating(num);
                        }}
                        className={`min-h-[46px] rounded-xl border-2 border-[#121212] font-mono text-lg font-bold tabular-nums transition-transform ${
                          selected
                            ? 'bg-[#E5382B] text-white -translate-y-0.5 shadow-[3px_3px_0px_#121212]'
                            : 'bg-[#FAF6EE] text-[#121212] hover:bg-[#F1EAE0]'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5">
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  aria-label="Controle deslizante da sua nota pessoal"
                  className="pop-slider"
                  style={{ '--slider-thumb': '#E5382B' } as React.CSSProperties}
                />
                <div className="mt-1.5 flex justify-between text-xs font-semibold text-[#4A4843]">
                  <span>1 · Detesto</span>
                  <span>5 · Neutro</span>
                  <span>10 · Amo</span>
                </div>
              </div>
            </section>

            {/* Control 2: Group Average Guess (1.0 to 10.0) */}
            <section className="pop-card flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-[#121212]">
                      2. Palpite da Média
                    </h2>
                    <p className="mt-0.5 text-sm text-[#4A4843]">
                      Qual será a média exata de toda a sala?
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-4xl font-bold leading-none text-[#1D4ED8] tabular-nums">
                      {guess.toFixed(1)}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#4A4843]">
                      100 pts no exato
                    </div>
                  </div>
                </div>

                {/* Precision Slider */}
                <div className="mt-7">
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.1}
                    value={guess}
                    onChange={(e) => setGuess(Math.round(Number(e.target.value) * 10) / 10)}
                    aria-label="Palpite da média da sala de 1.0 a 10.0"
                    className="pop-slider"
                    style={{ '--slider-thumb': '#1D4ED8' } as React.CSSProperties}
                  />
                  <div className="mt-1.5 flex justify-between font-mono text-xs font-semibold text-[#4A4843] tabular-nums">
                    <span>1.0</span>
                    <span>4.0</span>
                    <span>7.0</span>
                    <span>10.0</span>
                  </div>
                </div>
              </div>

              {/* Fine-tune Decimal Controls */}
              <div className="mt-6">
                <div className="grid grid-cols-4 gap-2">
                  {([-0.5, -0.1, 0.1, 0.5] as const).map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => adjustGuess(delta)}
                      className="pop-btn min-h-[44px] rounded-lg bg-[#FAF6EE] px-2 py-2 font-mono text-sm font-bold text-[#121212] tabular-nums whitespace-nowrap"
                    >
                      {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Primary Confirm CTA */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleConfirm}
              className="pop-btn flex w-full max-w-md items-center justify-center gap-2.5 rounded-xl bg-[#0E9F6E] px-8 py-4 text-lg font-bold text-white whitespace-nowrap"
            >
              <Send className="h-5 w-5 shrink-0" />
              <span>Confirmar Resposta</span>
            </button>
          </div>
        </div>
      ) : (
        /* Submitted Waiting View */
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="pop-card mt-6 rounded-2xl p-6 sm:p-8"
        >
          <div className="flex flex-col items-start justify-between gap-4 border-b-2 border-[#121212]/10 pb-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#121212] bg-[#0E9F6E] text-white">
                <Check className="h-6 w-6 stroke-[2.8]" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#121212]">
                  Resposta confirmada!
                </h2>
                <p className="text-sm text-[#4A4843]">
                  Aguardando o restante da sala encerrar a votação...
                </p>
              </div>
            </div>

            {submittedValues && (
              <div className="flex items-center gap-5 rounded-xl border-2 border-[#121212] bg-[#FAF6EE] px-5 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#4A4843]">Sua nota</div>
                  <div className="font-mono text-2xl font-bold text-[#E5382B] tabular-nums">
                    {submittedValues.rating}
                  </div>
                </div>
                <div className="h-8 w-0.5 bg-[#121212]/20" />
                <div>
                  <div className="text-xs font-semibold text-[#4A4843]">Seu palpite</div>
                  <div className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
                    {submittedValues.guess.toFixed(1)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {activePlayers.map((p) => (
              <div
                key={p.id}
                className={`flex items-center gap-2.5 rounded-xl border-2 p-2.5 ${
                  p.hasSubmitted
                    ? 'border-[#121212] bg-[#D1FAE5]'
                    : 'border-[#121212]/25 bg-[#FAF6EE] opacity-75'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#121212]">{p.name}</div>
                  <div className="text-[11px] font-semibold text-[#4A4843]">
                    {p.hasSubmitted ? 'Confirmado' : 'Pensando...'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.section>
      )}
    </main>
  );
}
