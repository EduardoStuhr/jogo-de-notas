import { LogOut, Volume2, VolumeX } from 'lucide-react';
import type { RoomState } from '../shared/types';

interface TopBarProps {
  room: RoomState | null;
  muted: boolean;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
}

const PHASE_LABELS: Record<RoomState['phase'], string> = {
  LOBBY: 'Lobby',
  VOTING: 'Votação',
  REVEAL: 'Resultado',
  PODIUM: 'Pódio Final',
};

export function TopBar({
  room,
  muted,
  onToggleMute,
  onLeaveRoom,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#121212] bg-[#FAF6EE]/95 backdrop-blur-xs">
      <div className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            if (room) {
              e.preventDefault();
            }
          }}
          className="font-display text-lg font-extrabold tracking-tight text-[#121212] whitespace-nowrap shrink-0 sm:text-xl"
        >
          Batalha de Notas
        </a>

        {/* Zone 2: Clean Unboxed Room Context */}
        <div className="hidden min-w-0 items-center gap-2 text-sm font-semibold text-[#4A4843] md:flex">
          {room ? (
            <>
              <span className="font-mono font-bold text-[#121212]">{room.roomId}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{room.players.length} jogadores</span>
              <span aria-hidden="true">·</span>
              <span>{PHASE_LABELS[room.phase]}</span>
            </>
          ) : (
            <span>Notas de 1 a 10 · Previsão social em tempo real</span>
          )}
        </div>

        {/* Zone 3: Functional Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Ativar sons do jogo' : 'Silenciar sons do jogo'}
            title={muted ? 'Ativar sons' : 'Silenciar sons'}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-[#121212] bg-white px-3 text-xs font-bold text-[#121212] whitespace-nowrap shrink-0 hover:bg-[#F1EAE0]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{muted ? 'Som mudo' : 'Som ligado'}</span>
          </button>

          {room && (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-[#121212] bg-white px-3.5 text-xs font-bold text-[#121212] whitespace-nowrap shrink-0 hover:bg-[#FEE2E2] hover:text-[#991B1B]"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sair</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
