import { parseGameState } from './gameLogic';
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
  return (
    d.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' Uhr'
  );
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
    return buildSlotMetaFromState(
      slotIndex,
      full.slotName || `Speicherplatz ${slotIndex}`,
      full,
      full.playTimeSec || 0
    );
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
  return [readLocalSlotMeta(1), readLocalSlotMeta(2), readLocalSlotMeta(3)];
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
    return {
      ok: false,
      meta: buildSlotMetaFromState(safeSlot, name, payload, payload.playTimeSec || 0),
      error: 'Speicherplatz konnte lokal nicht geschrieben werden (Speicher evtl. voll).',
    };
  }

  return { ok: true, meta: buildSlotMetaFromState(safeSlot, name, payload, payload.playTimeSec || 0) };
}

export async function loadSlot(
  slotIndex: number
): Promise<{ ok: boolean; state: GameState | null; error?: string }> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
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
    try {
      const bkp = localStorage.getItem(`${SLOT_PREFIX}${safeSlot}_backup`);
      if (bkp) {
        const full = parseGameState(JSON.parse(bkp) as Partial<GameState>);
        setActiveSlotIndex(safeSlot);
        return { ok: true, state: full };
      }
    } catch {
      // Corrupt backup as well
    }
    return { ok: false, state: null, error: 'Spielstand ist beschädigt.' };
  }
}

export async function renameSlot(slotIndex: number, newName: string): Promise<boolean> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  const clean = newName.trim() || `Speicherplatz ${safeSlot}`;
  try {
    const raw = readLocalSlotRaw(safeSlot);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    parsed.slotName = clean;
    const serialized = JSON.stringify(parsed);
    localStorage.setItem(`${SLOT_PREFIX}${safeSlot}`, serialized);
    if (safeSlot === 1) {
      localStorage.setItem(LEGACY_SAVE_KEY, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

export async function deleteSlot(slotIndex: number): Promise<boolean> {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${safeSlot}`);
    localStorage.removeItem(`${SLOT_PREFIX}${safeSlot}_backup`);
    if (safeSlot === 1) {
      localStorage.removeItem(LEGACY_SAVE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
