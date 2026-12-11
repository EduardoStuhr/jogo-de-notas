import { ArrowRight, Plus, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AVATAR_OPTIONS, COLOR_OPTIONS } from '../shared/topics';
import type { AvatarId } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface HomeScreenProps {
  initialRoomCode: string | null;
  defaultName: string;
  defaultAvatar: AvatarId;
  defaultColor: string;
  isBusy: boolean;
  errorMessage: string | null;
  onCreateRoom: (name: string, avatar: AvatarId, color: string) => void;
  onJoinRoom: (roomId: string, name: string, avatar: AvatarId, color: string) => void;
  onClearRoomCode: () => void;
}

export function HomeScreen({
  initialRoomCode,
  defaultName,
  defaultAvatar,
  defaultColor,
  isBusy,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onClearRoomCode,
}: HomeScreenProps) {
  const [name, setName] = useState(defaultName);
  const [avatar, setAvatar] = useState<AvatarId>(defaultAvatar);
  const [color, setColor] = useState(defaultColor);
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [roomCode, setRoomCode] = useState(initialRoomCode ?? '');
  const [roomPreview, setRoomPreview] = useState<{
    exists: boolean;
    playerCount: number;
    phase?: string;
  } | null>(null);

  useEffect(() => {
    if (initialRoomCode) {
      setMode('join');
      setRoomCode(initialRoomCode);
      fetch(`/api/rooms/${encodeURIComponent(initialRoomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) setRoomPreview(data);
        })
        .catch(() => {
          setRoomPreview(null);
        });
    } else {
      setRoomPreview(null);
    }
  }, [initialRoomCode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    soundEngine.playClick();
    if (mode === 'join') {
      onJoinRoom(roomCode.trim().toUpperCase(), name.trim(), avatar, color);
    } else {
      onCreateRoom(name.trim(), avatar, color);
    }
  };

  const canSubmit =
    !isBusy &&
    name.trim().length >= 2 &&
    (mode === 'create' || roomCode.trim().length >= 3);

  return (
    <main className="mx-auto w-full max-w-[1160px] px-4 py-8 sm:px-6 lg:py-12">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* Left Column: Editorial Retro-Pop Poster & Rules */}
        <section className="flex flex-col justify-between gap-8 lg:col-span-6">
          <div className="space-y-5">
            <p className="text-sm font-semibold text-[#4A4843]">
              Party game multiplayer em tempo real · 2 a 10 jogadores · Direto no navegador
            </p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#121212] sm:text-5xl lg:text-[3.5rem]">
              Você conhece mesmo o gosto do seu grupo?
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#4A4843] sm:text-lg">
              Em <strong className="font-semibold text-[#121212]">Batalha de Notas (1 a 10)</strong>,
              todo mundo avalia temas polêmicos do cotidiano e tenta cravar qual será a média exata
              da sala. Acertou na mosca? São 100 pontos na hora.
            </p>
          </div>

          {/* 3-Step Visual Mechanics Strip */}
          <div className="pop-card rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-[#121212]">
              Como funciona cada rodada
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <div className="font-mono text-sm font-bold text-[#E5382B] tabular-nums">
                  01. Sua Nota
                </div>
                <p className="text-sm leading-snug text-[#4A4843]">
                  Dê uma nota sincera de 1 a 10 para o tema que surgir na tela.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                  02. Seu Palpite
                </div>
                <p className="text-sm leading-snug text-[#4A4843]">
                  Chute a média exata do grupo entre 1.0 e 10.0 antes do tempo acabar.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-mono text-sm font-bold text-[#0E9F6E] tabular-nums">
                  03. Revelação
                </div>
                <p className="text-sm leading-snug text-[#4A4843]">
                  A média aparece, os votos polêmicos viram debate e quem chega mais perto pontua.
                </p>
              </div>
            </div>
            <div className="mt-5 border-t-2 border-[#121212]/10 pt-4 text-xs text-[#4A4843] sm:text-sm">
              <span className="font-semibold text-[#121212]">Fórmula de pontuação:</span>{' '}
              <span className="font-mono text-[#121212] tabular-nums">
                max(0, 100 - |palpite - média| × 20)
              </span>{' '}
              · 100 pts no acerto exato
            </div>
          </div>
        </section>

        {/* Right Column: Interactive Profile & Room Entry Card */}
        <section className="lg:col-span-6">
          <div className="pop-card-lg flex h-full flex-col justify-between rounded-2xl p-6 sm:p-8">
            <div>
              {/* Mode Switcher */}
              <div
                className="grid grid-cols-2 gap-2 rounded-xl border-2 border-[#121212] bg-[#F1EAE0] p-1.5"
                role="tablist"
                aria-label="Modo de entrada na sala"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  onClick={() => {
                    soundEngine.playClick();
                    setMode('create');
                    if (initialRoomCode) onClearRoomCode();
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold whitespace-nowrap transition-colors ${
                    mode === 'create'
                      ? 'border-2 border-[#121212] bg-[#FACC15] text-[#121212]'
                      : 'border-2 border-transparent text-[#4A4843] hover:text-[#121212]'
                  }`}
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>Criar Nova Sala</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'join'}
                  onClick={() => {
                    soundEngine.playClick();
                    setMode('join');
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold whitespace-nowrap transition-colors ${
                    mode === 'join'
                      ? 'border-2 border-[#121212] bg-[#FACC15] text-[#121212]'
                      : 'border-2 border-transparent text-[#4A4843] hover:text-[#121212]'
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" />
                  <span>Entrar com Código</span>
                </button>
              </div>

              {initialRoomCode && mode === 'join' && (
                <div className="mt-4 rounded-xl border-2 border-[#121212] bg-[#FAF6EE] px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#121212]">
                      Convite para a sala{' '}
                      <span className="font-mono font-bold text-[#1D4ED8]">{initialRoomCode}</span>
                    </span>
                    {roomPreview && (
                      <span className="text-xs font-medium text-[#4A4843] tabular-nums">
                        {roomPreview.exists
                          ? `${roomPreview.playerCount}/10 na sala · ${
                              roomPreview.phase === 'LOBBY' ? 'Aberta no lobby' : 'Partida em curso'
                            }`
                          : 'Sala não encontrada no servidor'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-6">
                {/* Nickname + Live Avatar Preview */}
                <div className="flex items-end gap-4">
                  <PlayerAvatar avatar={avatar} color={color} size="lg" />
                  <div className="flex-1">
                    <label
                      htmlFor="nickname-input"
                      className="block text-sm font-bold text-[#121212]"
                    >
                      Seu apelido
                    </label>
                    <input
                      id="nickname-input"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={18}
                      placeholder="Ex.: Carol, Gui, MagoDasNotas"
                      autoComplete="nickname"
                      required
                      className="mt-1.5 w-full rounded-lg border-2 border-[#121212] bg-[#FFFDF7] px-3.5 py-2.5 text-base font-semibold text-[#121212] placeholder:font-normal placeholder:text-[#4A4843]/70 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
                    />
                  </div>
                </div>

                {/* Room Code input when in Join mode */}
                {mode === 'join' && (
                  <div>
                    <label
                      htmlFor="room-code-input"
                      className="block text-sm font-bold text-[#121212]"
                    >
                      Código da sala
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      value={roomCode}
                      onChange={(e) =>
                        setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      maxLength={12}
                      placeholder="Ex.: NOTAS482"
                      required
                      className="mt-1.5 w-full rounded-lg border-2 border-[#121212] bg-[#FFFDF7] px-3.5 py-2.5 font-mono text-base font-bold uppercase tracking-wider text-[#121212] placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#4A4843]/70 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
                    />
                  </div>
                )}

                {/* Avatar Picker */}
                <div>
                  <span className="block text-sm font-bold text-[#121212]">
                    Escolha seu avatar
                  </span>
                  <div className="mt-2 grid grid-cols-4 gap-2.5 sm:grid-cols-8">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = avatar === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setAvatar(opt.id);
                          }}
                          title={opt.label}
                          aria-label={`Avatar ${opt.label}`}
                          aria-pressed={selected}
                          className={`flex flex-col items-center justify-center rounded-lg border-2 p-1.5 transition-transform ${
                            selected
                              ? 'border-[#121212] bg-[#FACC15] -translate-y-0.5'
                              : 'border-[#121212]/25 bg-[#FAF6EE] hover:border-[#121212]'
                          }`}
                        >
                          <PlayerAvatar avatar={opt.id} color={color} size="sm" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Swatch Picker */}
                <div>
                  <span className="block text-sm font-bold text-[#121212]">
                    Cor do jogador
                  </span>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {COLOR_OPTIONS.map((c) => {
                      const selected = color === c.hex;
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setColor(c.hex);
                          }}
                          aria-label={c.name}
                          aria-pressed={selected}
                          className={`h-10 w-10 rounded-lg border-2 border-[#121212] transition-transform ${
                            selected ? 'scale-110 ring-2 ring-[#121212] ring-offset-2 ring-offset-white' : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg border-2 border-[#121212] bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#991B1B]"
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="pop-btn flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5382B] px-6 py-4 text-base font-bold text-white whitespace-nowrap"
                >
                  <span>
                    {isBusy
                      ? 'Conectando...'
                      : mode === 'create'
                        ? 'Criar Sala e Gerar Link'
                        : 'Entrar na Sala'}
                  </span>
                  <ArrowRight className="h-5 w-5 shrink-0" />
                </button>
              </form>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
