import { useEffect } from 'react';
import { GameShell } from './components/GameShell';
import { bootGame } from './engine/bootstrap-game';
import { useAppStore } from './stores/useAppStore';

export function App() {
  const setSnapshot = useAppStore((s) => s.setSnapshot);

  useEffect(() => {
    return bootGame({
      onSnapshot: setSnapshot,
    });
  }, [setSnapshot]);

  return <GameShell />;
}
