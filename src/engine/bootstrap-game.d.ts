import type { AppShellSnapshot } from '../core/types';

export interface BootGameHooks {
  onSnapshot?: (snapshot: AppShellSnapshot) => void;
}

export declare function bootGame(hooks?: BootGameHooks): () => void;
