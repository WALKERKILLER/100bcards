import { useEffect, useState, useSyncExternalStore } from 'react';
import { GameShell } from './components/GameShell';
import { bootGame } from './engine/bootstrap-game';
import { useAppStore } from './stores/useAppStore';
import { cloud } from './sync/client';

const initialized = cloud.initialize();

export function App() {
  const setSnapshot = useAppStore((s) => s.setSnapshot);
  const state = useSyncExternalStore(cloud.subscribe, cloud.getSnapshot);
  const [ready, setReady] = useState(!state.enabled);

  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | undefined;
    void initialized.then(() => {
      if (disposed) return;
      setReady(true);
      if (cloud.getSnapshot().locked) return;
      const owner = cloud.getSnapshot().owner;
      stop = bootGame({
        onSnapshot: setSnapshot,
        onReady: (engine) => cloud.attach(engine),
        ...(state.enabled
          ? {
              cloud,
              onSave: cloud.writeSave,
              initialSave: cloud.initialSave(),
              initialPool: cloud.catalog(),
              initialDerived: cloud.initialDerived(),
              onDerivedSave: cloud.writeDerived,
              storageKey: `100bcards-engine:${owner}`,
            }
          : {}),
      });
    });
    return () => {
      disposed = true;
      stop?.();
    };
  }, [setSnapshot]);

  return (
    <>
      <GameShell />
      {(!ready || state.locked) && (
        <div className="cloud-blocker" role="status">
          <div className="grp-card cloud-blocker-card">
            <h2>{state.locked ? '档案已在另一标签页打开' : '正在读取本地档案'}</h2>
            <p className="grp-sub">
              {state.message || '请关闭另一标签页后重新载入，以免同时改写同一份进度。'}
            </p>
            {state.locked && (
              <div className="cloud-submit-row">
                <button type="button" className="cloud-btn-primary" onClick={() => location.reload()}>
                  重新载入
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
