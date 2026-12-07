import type { AppShellSnapshot } from '../core/types';
import type { CloudClient, EnginePort } from '../sync/client';
import type { GameSave, Pool } from '../core/cloud-contract';

export interface BootGameHooks {
  onSnapshot?: (snapshot: AppShellSnapshot) => void;
  onReady?: (engine: EnginePort) => void;
  onSave?: (save: GameSave) => void;
  initialSave?: GameSave | null;
  storageKey?: string;
  cloud?: CloudClient;
  initialPool?: Pool | null;
  initialDerived?: unknown;
  onDerivedSave?: (derived: unknown) => void;
}

export declare function bootGame(hooks?: BootGameHooks): () => void;
