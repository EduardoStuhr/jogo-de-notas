import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { PodiumScreen } from './components/PodiumScreen';
import { RevealScreen } from './components/RevealScreen';
import { TopBar } from './components/TopBar';
import { VotingScreen } from './components/VotingScreen';
import { useGameSocket } from './hooks/useGameSocket';
import { soundEngine } from './utils/sound';

export default function App() {
  const game = useGameSocket();
  const [muted, setMuted] = useState(false);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next) {
      soundEngine.playClick();
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        room={game.room}
        muted={muted}
        onToggleMute={handleToggleMute}
        onLeaveRoom={() => {
          soundEngine.playClick();
          void game.leaveRoom();
        }}
      />

      <div className="flex-1">
        {!game.room && (
          <HomeScreen
            initialRoomCode={game.urlRoomCode}
            defaultName={game.storedProfile.name}
            defaultAvatar={game.storedProfile.avatar}
            defaultColor={game.storedProfile.color}
            isBusy={game.isBusy}
            errorMessage={game.errorMessage}
            onCreateRoom={(name, avatar, color) => {
              void game.createRoom(name, avatar, color);
            }}
            onJoinRoom={(roomId, name, avatar, color) => {
              void game.joinRoom(roomId, name, avatar, color);
            }}
            onClearRoomCode={game.clearUrlRoomCode}
          />
        )}

        {game.room?.phase === 'LOBBY' && (
          <LobbyScreen
            room={game.room}
            currentPlayerId={game.playerId}
            errorMessage={game.errorMessage}
            onToggleReady={() => void game.toggleReady()}
            onUpdateSettings={(s) => void game.updateSettings(s)}
            onAddCustomTopic={(t) => void game.addCustomTopic(t)}
            onRemoveCustomTopic={(i) => void game.removeCustomTopic(i)}
            onAddBot={() => void game.addBot()}
            onRemoveBot={(id) => void game.removeBot(id)}
            onStartGame={() => void game.startGame()}
          />
        )}

        {game.room?.phase === 'VOTING' && (
          <VotingScreen
            room={game.room}
            currentPlayerId={game.playerId}
            onSubmitVote={(rating, guess) => void game.submitVote(rating, guess)}
          />
        )}

        {game.room?.phase === 'REVEAL' && (
          <RevealScreen
            room={game.room}
            currentPlayerId={game.playerId}
            reactions={game.reactions}
            onSendReaction={(emoji) => void game.sendReaction(emoji)}
            onNextRound={() => void game.nextRound()}
          />
        )}

        {game.room?.phase === 'PODIUM' && (
          <PodiumScreen
            room={game.room}
            currentPlayerId={game.playerId}
            onPlayAgain={() => void game.playAgain()}
            onLeaveRoom={() => void game.leaveRoom()}
          />
        )}
      </div>
    </div>
  );
}
