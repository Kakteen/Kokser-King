import { parseGameState } from './gameLogic';
import { multiplayerClient } from './multiplayerClient';
import type { DistrictId, GameState, SaveSlotMeta } from './types';

const SLOT_PREFIX = 'syndicat_i_slot_';
const ACTIVE_SLOT_KEY = 'syndicat_i_active_slot';
const LEGACY_SAVE_KEY = 'syndicat_i_save_v1';

export function getActiveSlotIndex(): number {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    if (!raw) return 1;
    const n = Number(raw);
    return n >= 1 && n <= 3 ? n : 1;
  } catch {
    return 1;
  }
}

export function setActiveSlotIndex(index: number): void {
  const safe = Math.max(1, Math.min(3, Math.round(index)));
  try {
    localStorage.setItem(ACTIVE_SLOT_KEY, String(safe));
  } catch {
    // Ignore storage errors
  }
}

export function formatPlayTime(seconds: number): string {
  if (!seconds || seconds <= 0) return 'Neu';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return `${hours} Std. ${minutes} Min.`;
  }
  return `${Math.max(1, minutes)} Min.`;
}

export function formatSaveDate(timestamp: number): string {
  if (!timestamp) return 'Noch nie';
  const d = new Date(timestamp);
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' Uhr';
}

function getAuthHeader(): Record<string, string> {
  const token = multiplayerClient.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function buildSlotMetaFromState(
  slotIndex: number,
  name: string,
  state: GameState,
  playTimeSec: number
): SaveSlotMeta {
  const unlockedCount = Object.values(state.districtQuests ?? {}).filter((q) => q.unlocked).length;
  const housesCount = Object.values(state.houses ?? {}).filter((h) => h.owned).length;
  return {
    slotIndex,
    name: name || state.slotName || `Speicherplatz ${slotIndex}`,
    updatedAt: state.lastSavedAt || Date.now(),
    playTimeSec: Math.round(playTimeSec || state.playTimeSec || 0),
    level: state.level || 1,
    cash: state.cash || 0,
    bank: state.bank || 0,
    district: (state.playerPosition?.district ?? 'downtown') as DistrictId,
    unlockedDistrictsCount: Math.max(1, unlockedCount),
    ownedHousesCount: Math.max(1, housesCount),
    hasData: true,
  };
}

export function readLocalSlotRaw(slotIndex: number): string | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotIndex}`);
    if (raw) return raw;
    if (slotIndex === 1) {
      return localStorage.getItem(LEGACY_SAVE_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

export function readLocalSlotMeta(slotIndex: number): SaveSlotMeta {
  const raw = readLocalSlotRaw(slotIndex);
  if (!raw) {
    return {
      slotIndex,
      name: `Speicherplatz ${slotIndex}`,
      updatedAt: 0,
      playTimeSec: 0,
      level: 1,
      cash: 0,
      bank: 0,
      district: 'downtown',
      unlockedDistrictsCount: 0,
      ownedHousesCount: 0,
      hasData: false,
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const full = parseGameState(parsed);
    return buildSlotMetaFromState(slotIndex, full.slotName || `Speicherplatz ${slotIndex}`, full, full.playTimeSec || 0);
  } catch {
    return {
      slotIndex,
      name: `Speicherplatz ${slotIndex}`,
      updatedAt: 0,
      playTimeSec: 0,
      level: 1,
      cash: 0,
      bank: 0,
      district: 'downtown',
      unlockedDistrictsCount: 0,
      ownedHousesCount: 0,
      hasData: false,
    };
  }
}

export async function listSaveSlots(): Promise<SaveSlotMeta[]> {
  // Always prepare local fallback meta
  const localSlots: SaveSlotMeta[] = [
    readLocalSlotMeta(1),
    readLocalSlotMeta(2),
    readLocalSlotMeta(3),
  ];

  try {
    const res = await fetch('/api/save-slots', {
      headers: { ...getAuthHeader() },
    });
    if (res.ok) {
      const data = await res.json() as { slots?: SaveSlotMeta[] };
      if (Array.isArray(data.slots) && data.slots.length === 3) {
        // Merge with local if server slot is empty but local has data
        return data.slots.map((serverSlot, idx) => {
          const localSlot = localSlots[idx];
          if (!serverSlot.hasData && localSlot?.hasData) {
            return localSlot;
          }
          if (serverSlot.hasData && localSlot?.hasData) {
            // Pick newest
            return serverSlot.updatedAt >= localSlot.updatedAt ? serverSlot : localSlot;
          }
          return serverSlot;
        });
      }
    }
  } catch {
    // Ignore network error and return local slots
  }

  return localSlots;
}

export async function saveSlot(
  slotIndex: number,
  state: GameState,
  customName?: string
): Promise<{ ok: boolean; meta: SaveSlotMeta; error?: string }> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  const now = Date.now();
  const name = customName?.trim() || state.slotName || `Speicherplatz ${safeSlot}`;

  const payload: GameState = {
    ...state,
    lastSavedAt: now,
    activeSlotIndex: safeSlot,
    slotName: name,
  };

  // 1. Dual Local Persistence with automatic backup
  try {
    const existing = localStorage.getItem(`${SLOT_PREFIX}${safeSlot}`);
    if (existing) {
      localStorage.setItem(`${SLOT_PREFIX}${safeSlot}_backup`, existing);
    }
    const serialized = JSON.stringify(payload);
    localStorage.setItem(`${SLOT_PREFIX}${safeSlot}`, serialized);
    if (safeSlot === 1) {
      localStorage.setItem(LEGACY_SAVE_KEY, serialized);
    }
    setActiveSlotIndex(safeSlot);
  } catch (err) {
    console.warn('LocalStorage save failed:', err);
  }

  const meta = buildSlotMetaFromState(safeSlot, name, payload, payload.playTimeSec || 0);

  // 2. Server Persistence in SQLite
  try {
    const res = await fetch(`/api/save-slots/${safeSlot}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({
        name,
        state: payload,
        playTimeSec: payload.playTimeSec || 0,
      }),
    });
    if (res.ok) {
      const data = await res.json() as { slot?: SaveSlotMeta };
      return { ok: true, meta: data.slot || meta };
    }
  } catch {
    // Network offline; local save succeeded
  }

  return { ok: true, meta };
}

export async function loadSlot(
  slotIndex: number
): Promise<{ ok: boolean; state: GameState | null; error?: string }> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));

  // 1. Try server first
  try {
    const res = await fetch(`/api/save-slots/${safeSlot}`, {
      headers: { ...getAuthHeader() },
    });
    if (res.ok) {
      const data = await res.json() as { state?: Partial<GameState> };
      if (data?.state) {
        const full = parseGameState(data.state);
        setActiveSlotIndex(safeSlot);
        return { ok: true, state: full };
      }
    }
  } catch {
    // Fall back to local
  }

  // 2. Fall back to local storage
  const raw = readLocalSlotRaw(safeSlot);
  if (!raw) {
    return { ok: false, state: null, error: 'Kein Spielstand auf diesem Speicherplatz vorhanden.' };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const full = parseGameState(parsed);
    setActiveSlotIndex(safeSlot);
    return { ok: true, state: full };
  } catch {
    // Try backup if available
    try {
      const bkp = localStorage.getItem(`${SLOT_PREFIX}${safeSlot}_backup`);
      if (bkp) {
        const full = parseGameState(JSON.parse(bkp) as Partial<GameState>);
        setActiveSlotIndex(safeSlot);
        return { ok: true, state: full };
      }
    } catch {
      // Corrupt
    }
    return { ok: false, state: null, error: 'Spielstand ist beschädigt.' };
  }
}

export async function renameSlot(slotIndex: number, newName: string): Promise<boolean> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  const clean = newName.trim() || `Speicherplatz ${safeSlot}`;

  // Update local
  try {
    const raw = readLocalSlotRaw(safeSlot);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameState>;
      parsed.slotName = clean;
      localStorage.setItem(`${SLOT_PREFIX}${safeSlot}`, JSON.stringify(parsed));
      if (safeSlot === 1) {
        localStorage.setItem(LEGACY_SAVE_KEY, JSON.stringify(parsed));
      }
    }
  } catch {
    // Ignore
  }

  // Update server
  try {
    const res = await fetch(`/api/save-slots/${safeSlot}/rename`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ name: clean }),
    });
    return res.ok;
  } catch {
    return true; // Local update succeeded
  }
}

export async function deleteSlot(slotIndex: number): Promise<boolean> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));

  // Delete local
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${safeSlot}`);
    if (safeSlot === 1) {
      localStorage.removeItem(LEGACY_SAVE_KEY);
    }
  } catch {
    // Ignore
  }

  // Delete server
  try {
    const res = await fetch(`/api/save-slots/${safeSlot}`, {
      method: 'DELETE',
      headers: { ...getAuthHeader() },
    });
    return res.ok;
  } catch {
    return true;
  }
}
