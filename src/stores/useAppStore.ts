import { create } from 'zustand';
import type { AppShellSnapshot } from '../core/types';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline';

interface AppStoreState extends AppShellSnapshot {
  syncStatus: SyncStatus;
  setSnapshot: (snap: AppShellSnapshot) => void;
  setSyncStatus: (status: SyncStatus) => void;
}

export const useAppStore = create<AppStoreState>((set) => ({
  screen: 'home',
  groupCount: 0,
  adminUnlocked: false,
  totalDraws: 0,
  level: 1,
  syncStatus: 'local',
  setSnapshot: (snap) => set(snap),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
}));
