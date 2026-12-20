import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DISTRICTS,
  DISTRICT_ORDER,
  PROPERTIES,
  createInitialDistrictQuests,
  createInitialGameState,
  createInitialTerritoryControl,
} from '../src/game/gameData.ts';
import { HOUSE_BY_ID, createInitialPlayerHouses } from '../src/game/housesData.ts';
import {
  VEHICLE_CATALOG_BY_ID,
  normalizeCatalogModel,
  resolveVehicleStats,
  type OwnedVehicleRecord,
  type VehicleKeyPermission,
} from '../src/game/vehiclesData.ts';
import type {
  DistrictId,
  DistrictQuestProgress,
  GameState,
  PlayerHouseState,
  SaveSlotMeta,
} from '../src/game/types.ts';
import type {
  ChatMessageEntry,
  CityProgressPreset,
  FriendEntry,
  FriendRequestEntry,
  PlayerWorldState,
  SharedWorldState,
  UserAccount,
  WorldDifficulty,
  WorldHouseInstance,
  WorldInviteEntry,
  WorldMemberSummary,
  WorldPreviewTheme,
  WorldRole,
  WorldSummary,
  WorldVehicleState,
} from '../src/game/multiplayerTypes.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'syndicat.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    username_lower TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friend_requests (
    id TEXT PRIMARY KEY,
    from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friendships (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, friend_id)
  );

  CREATE TABLE IF NOT EXISTS worlds (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visibility TEXT NOT NULL,
    max_players INTEGER NOT NULL,
    difficulty TEXT NOT NULL,
    starting_cash INTEGER NOT NULL,
    city_progress TEXT NOT NULL,
    cheats_enabled INTEGER NOT NULL,
    preview_theme TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL,
    last_played_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS world_members (
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS world_invites (
    id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS world_states (
    world_id TEXT PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE,
    shared_state_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS world_player_states (
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pos_x REAL NOT NULL,
    pos_y REAL NOT NULL,
    pos_z REAL NOT NULL,
    yaw REAL NOT NULL,
    cash INTEGER NOT NULL,
    bank INTEGER NOT NULL,
    xp INTEGER NOT NULL,
    level INTEGER NOT NULL,
    heat REAL NOT NULL,
    wanted_stars INTEGER NOT NULL,
    stamina REAL NOT NULL,
    backpack_json TEXT NOT NULL,
    upgrades_json TEXT NOT NULL,
    district_progress_json TEXT NOT NULL DEFAULT '{}',
    houses_json TEXT NOT NULL DEFAULT '{}',
    vehicle_id TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS world_chat (
    id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS solo_save_slots (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'local',
    slot_index INTEGER NOT NULL,
    name TEXT NOT NULL,
    state_json TEXT NOT NULL,
    play_time_sec INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(user_id, slot_index)
  );

  CREATE TABLE IF NOT EXISTS solo_save_backups (
    id TEXT PRIMARY KEY,
    slot_id TEXT NOT NULL,
    state_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS world_owned_vehicles (
    id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    catalog_id TEXT NOT NULL,
    name TEXT NOT NULL,
    model TEXT NOT NULL,
    color TEXT NOT NULL,
    condition REAL NOT NULL DEFAULT 100,
    plate TEXT NOT NULL,
    key_code TEXT NOT NULL,
    is_spawned INTEGER NOT NULL DEFAULT 1,
    pos_x REAL NOT NULL,
    pos_z REAL NOT NULL,
    yaw REAL NOT NULL DEFAULT 0,
    purchased_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_world_owned_vehicles_world ON world_owned_vehicles(world_id);
  CREATE INDEX IF NOT EXISTS idx_world_owned_vehicles_owner ON world_owned_vehicles(world_id, owner_user_id);

  CREATE TABLE IF NOT EXISTS world_vehicle_permissions (
    id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    vehicle_id TEXT NOT NULL REFERENCES world_owned_vehicles(id) ON DELETE CASCADE,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    grantee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    can_drive INTEGER NOT NULL DEFAULT 1,
    expires_at INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE(vehicle_id, grantee_user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_world_veh_perms_vehicle ON world_vehicle_permissions(vehicle_id);
`);

try {
  db.exec(`ALTER TABLE world_player_states ADD COLUMN district_progress_json TEXT NOT NULL DEFAULT '{}'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE world_player_states ADD COLUMN houses_json TEXT NOT NULL DEFAULT '{}'`);
} catch {
  // Column already exists
}

const AVATAR_PALETTE = [
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#0ea5e9',
  '#a855f7',
  '#ec4899',
  '#06b6d4',
];

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function rowToUser(row: Record<string, unknown>): UserAccount {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarColor: String(row.avatar_color),
    bio: String(row.bio ?? ''),
    createdAt: Number(row.created_at),
    lastSeenAt: Number(row.last_seen_at),
  };
}

export function createUserAccount(usernameRaw: string, displayNameRaw: string, password: string): UserAccount {
  const username = usernameRaw.trim();
  const displayName = displayNameRaw.trim() || username;
  const usernameLower = username.toLowerCase();
  const id = `usr_${crypto.randomUUID()}`;
  const now = Date.now();
  const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, username, username_lower, display_name, password_hash, avatar_color, bio, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, '', ?, ?)`
  ).run(id, username, usernameLower, displayName, passwordHash, avatarColor, now, now);

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id)!;
  return rowToUser(row);
}

export function authenticateUser(usernameRaw: string, password: string): UserAccount | null {
  const usernameLower = usernameRaw.trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE username_lower = ?').get(usernameLower);
  if (!row) return null;
  if (!verifyPassword(password, String(row.password_hash))) return null;
  const now = Date.now();
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(now, String(row.id));
  return rowToUser({ ...row, last_seen_at: now });
}

export function getUserById(userId: string): UserAccount | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return row ? rowToUser(row) : null;
}

export function findUserByUsername(usernameRaw: string): UserAccount | null {
  const row = db
    .prepare('SELECT * FROM users WHERE username_lower = ?')
    .get(usernameRaw.trim().toLowerCase());
  return row ? rowToUser(row) : null;
}

export function searchUsersByPrefix(query: string, excludeUserId: string): UserAccount[] {
  const q = `%${query.trim().toLowerCase()}%`;
  const rows = db
    .prepare(
      `SELECT * FROM users
       WHERE id != ? AND (username_lower LIKE ? OR LOWER(display_name) LIKE ?)
       ORDER BY last_seen_at DESC
       LIMIT 12`
    )
    .all(excludeUserId, q, q);
  return rows.map(rowToUser);
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24 * 14; // 14 days
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    now,
    expiresAt
  );
  return token;
}

export function getUserByToken(token: string): UserAccount | null {
  if (!token) return null;
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get(token, now);
  return row ? rowToUser(row) : null;
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function touchUserSeen(userId: string): void {
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(Date.now(), userId);
}

// ==========================================
// FRIEND SYSTEM
// ==========================================

export function areFriends(a: string, b: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?')
    .get(a, b);
  return Boolean(row);
}

export function sendFriendRequest(fromUserId: string, toUsername: string): FriendRequestEntry {
  const target = findUserByUsername(toUsername);
  if (!target) {
    throw new Error('Spieler nicht gefunden.');
  }
  if (target.id === fromUserId) {
    throw new Error('Du kannst dir selbst keine Anfrage senden.');
  }
  if (areFriends(fromUserId, target.id)) {
    throw new Error('Ihr seid bereits befreundet.');
  }
  const existing = db
    .prepare(
      `SELECT id FROM friend_requests
       WHERE ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))
       AND status = 'pending'`
    )
    .get(fromUserId, target.id, target.id, fromUserId);
  if (existing) {
    throw new Error('Es existiert bereits eine offene Freundschaftsanfrage.');
  }

  const id = `fr_${crypto.randomUUID()}`;
  const now = Date.now();
  db.prepare(
    `INSERT INTO friend_requests (id, from_user_id, to_user_id, status, created_at)
     VALUES (?, ?, ?, 'pending', ?)`
  ).run(id, fromUserId, target.id, now);

  const fromUser = getUserById(fromUserId)!;
  return {
    id,
    fromUser,
    toUser: target,
    status: 'pending',
    createdAt: now,
  };
}

export function respondFriendRequest(
  requestId: string,
  userId: string,
  accept: boolean
): { request: FriendRequestEntry; accepted: boolean } {
  const row = db.prepare('SELECT * FROM friend_requests WHERE id = ?').get(requestId);
  if (!row) throw new Error('Anfrage nicht gefunden.');
  if (String(row.to_user_id) !== userId) throw new Error('Keine Berechtigung.');
  if (String(row.status) !== 'pending') throw new Error('Anfrage wurde bereits bearbeitet.');

  const status = accept ? 'accepted' : 'declined';
  db.prepare('UPDATE friend_requests SET status = ? WHERE id = ?').run(status, requestId);

  const fromId = String(row.from_user_id);
  const now = Date.now();
  if (accept) {
    db.prepare(
      'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
    ).run(fromId, userId, now);
    db.prepare(
      'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
    ).run(userId, fromId, now);
  }

  return {
    request: {
      id: requestId,
      fromUser: getUserById(fromId)!,
      toUser: getUserById(userId)!,
      status,
      createdAt: Number(row.created_at),
    },
    accepted: accept,
  };
}

export function listFriendsForUser(
  userId: string,
  onlineMap: Map<string, { worldId: string | null; worldName: string | null }>
): FriendEntry[] {
  const rows = db
    .prepare(
      `SELECT u.* FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ?
       ORDER BY u.display_name ASC`
    )
    .all(userId);

  return rows.map((r) => {
    const user = rowToUser(r);
    const presence = onlineMap.get(user.id);
    return {
      user,
      online: Boolean(presence),
      currentWorldId: presence?.worldId ?? null,
      currentWorldName: presence?.worldName ?? null,
    };
  });
}

export function listFriendRequestsForUser(userId: string): {
  incoming: FriendRequestEntry[];
  outgoing: FriendRequestEntry[];
} {
  const inRows = db
    .prepare(
      `SELECT * FROM friend_requests WHERE to_user_id = ? AND status = 'pending' ORDER BY created_at DESC`
    )
    .all(userId);
  const outRows = db
    .prepare(
      `SELECT * FROM friend_requests WHERE from_user_id = ? AND status = 'pending' ORDER BY created_at DESC`
    )
    .all(userId);

  const mapRow = (r: Record<string, unknown>): FriendRequestEntry => ({
    id: String(r.id),
    fromUser: getUserById(String(r.from_user_id))!,
    toUser: getUserById(String(r.to_user_id))!,
    status: String(r.status) as FriendRequestEntry['status'],
    createdAt: Number(r.created_at),
  });

  return {
    incoming: inRows.map(mapRow).filter((x) => Boolean(x.fromUser && x.toUser)),
    outgoing: outRows.map(mapRow).filter((x) => Boolean(x.fromUser && x.toUser)),
  };
}

// ==========================================
// WORLDS & PERSISTENCE
// ==========================================

export function createInitialVehicles(): WorldVehicleState[] {
  // All driveable vehicles must be purchased through the dealership and owned by a player.
  return [];
}

export function buildInitialSharedWorldState(
  cityProgress: CityProgressPreset,
  difficulty: WorldDifficulty
): SharedWorldState {
  const base = createInitialGameState();
  const tc = createInitialTerritoryControl();

  if (cityProgress === 'erweitert') {
    tc.vorstadt.unlocked = true;
    tc.geschaeftsviertel.unlocked = true;
    tc.hafen.unlocked = true;
  } else if (cityProgress === 'voll') {
    for (const id of DISTRICT_ORDER) {
      tc[id].unlocked = true;
    }
  }

  let benzieRep = base.benzieRep;
  let startingTime = base.timeOfDay;
  if (difficulty === 'kartell') {
    benzieRep = -15;
    startingTime = 20.5;
  } else if (difficulty === 'leicht') {
    benzieRep = 20;
  }

  return {
    day: 1,
    timeOfDay: startingTime,
    properties: base.properties,
    worldHouses: [],
    activeBatches: [],
    orders: base.orders,
    completedMissionIds: [],
    activeMissionIndex: 0,
    benzieRep,
    benzieStoryChapter: 1,
    completedStoryChapters: [],
    factionRelations: {
      ...base.factionRelations,
      benzie: benzieRep,
    },
    territoryControl: tc,
    marketMultiplier: base.marketMultiplier,
    npcLoyalty: base.npcLoyalty,
    npcLastDealTime: {},
    stats: base.stats,
    vehicles: createInitialVehicles(),
  };
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function createWorld(params: {
  ownerId: string;
  name: string;
  description: string;
  visibility: 'public' | 'private';
  maxPlayers: number;
  difficulty: WorldDifficulty;
  startingCash: number;
  cityProgress: CityProgressPreset;
  cheatsEnabled: boolean;
  previewTheme: WorldPreviewTheme;
}): WorldSummary {
  const id = `wld_${crypto.randomUUID()}`;
  const now = Date.now();
  const maxPlayers = Math.max(2, Math.min(16, Math.round(params.maxPlayers)));
  const startingCash = Math.max(0, Math.min(50000, Math.round(params.startingCash)));
  const inviteCode = generateInviteCode();

  db.prepare(
    `INSERT INTO worlds (
      id, name, description, owner_id, visibility, max_players,
      difficulty, starting_cash, city_progress, cheats_enabled,
      preview_theme, invite_code, created_at, last_played_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.name.trim(),
    params.description.trim(),
    params.ownerId,
    params.visibility,
    maxPlayers,
    params.difficulty,
    startingCash,
    params.cityProgress,
    params.cheatsEnabled ? 1 : 0,
    params.previewTheme,
    inviteCode,
    now,
    now
  );

  db.prepare(
    `INSERT INTO world_members (world_id, user_id, role, joined_at) VALUES (?, ?, 'besitzer', ?)`
  ).run(id, params.ownerId, now);

  const shared = buildInitialSharedWorldState(params.cityProgress, params.difficulty);
  db.prepare(
    `INSERT INTO world_states (world_id, shared_state_json, updated_at) VALUES (?, ?, ?)`
  ).run(id, JSON.stringify(shared), now);

  return getWorldSummary(id, params.ownerId, 0)!;
}

function rowToWorldSummary(
  row: Record<string, unknown>,
  myRole: WorldRole | null,
  onlineCount: number
): WorldSummary {
  const memberCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM world_members WHERE world_id = ?')
    .get(String(row.id));
  const owner = getUserById(String(row.owner_id));
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    ownerId: String(row.owner_id),
    ownerName: owner?.displayName ?? owner?.username ?? 'Unbekannt',
    visibility: String(row.visibility) as 'public' | 'private',
    maxPlayers: Number(row.max_players),
    onlineCount,
    memberCount: Number(memberCountRow?.cnt ?? 1),
    difficulty: String(row.difficulty) as WorldDifficulty,
    startingCash: Number(row.starting_cash),
    cityProgress: String(row.city_progress) as CityProgressPreset,
    cheatsEnabled: Number(row.cheats_enabled) === 1,
    previewTheme: String(row.preview_theme) as WorldPreviewTheme,
    inviteCode: String(row.invite_code),
    createdAt: Number(row.created_at),
    lastPlayedAt: Number(row.last_played_at),
    myRole,
    isOnline: onlineCount > 0,
  };
}

export function getWorldSummary(
  worldId: string,
  viewerUserId: string,
  onlineCount = 0
): WorldSummary | null {
  const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
  if (!row) return null;
  const mem = db
    .prepare('SELECT role FROM world_members WHERE world_id = ? AND user_id = ?')
    .get(worldId, viewerUserId);
  return rowToWorldSummary(row, mem ? (String(mem.role) as WorldRole) : null, onlineCount);
}

export function getWorldByInviteCode(code: string): Record<string, unknown> | undefined {
  return db
    .prepare('SELECT * FROM worlds WHERE UPPER(invite_code) = ?')
    .get(code.trim().toUpperCase());
}

export function listWorldsForUser(
  userId: string,
  getOnlineCount: (worldId: string) => number
): WorldSummary[] {
  const rows = db
    .prepare(
      `SELECT w.*, wm.role AS my_role FROM worlds w
       JOIN world_members wm ON wm.world_id = w.id
       WHERE wm.user_id = ?
       ORDER BY w.last_played_at DESC`
    )
    .all(userId);
  return rows.map((r) =>
    rowToWorldSummary(r, String(r.my_role) as WorldRole, getOnlineCount(String(r.id)))
  );
}

export function listPublicWorlds(
  viewerUserId: string,
  getOnlineCount: (worldId: string) => number
): WorldSummary[] {
  const rows = db
    .prepare(
      `SELECT w.*, wm.role AS my_role FROM worlds w
       LEFT JOIN world_members wm ON wm.world_id = w.id AND wm.user_id = ?
       WHERE w.visibility = 'public'
       ORDER BY w.last_played_at DESC
       LIMIT 30`
    )
    .all(viewerUserId);
  return rows.map((r) =>
    rowToWorldSummary(
      r,
      r.my_role ? (String(r.my_role) as WorldRole) : null,
      getOnlineCount(String(r.id))
    )
  );
}

export function getMemberRole(worldId: string, userId: string): WorldRole | null {
  const row = db
    .prepare('SELECT role FROM world_members WHERE world_id = ? AND user_id = ?')
    .get(worldId, userId);
  return row ? (String(row.role) as WorldRole) : null;
}

export function ensureWorldMember(
  worldId: string,
  userId: string,
  defaultRole: WorldRole = 'mitglied'
): WorldRole {
  const existing = getMemberRole(worldId, userId);
  if (existing) return existing;
  db.prepare(
    'INSERT INTO world_members (world_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
  ).run(worldId, userId, defaultRole, Date.now());
  return defaultRole;
}

export function updateWorldSettings(
  worldId: string,
  patch: {
    name?: string;
    description?: string;
    visibility?: 'public' | 'private';
    maxPlayers?: number;
    cheatsEnabled?: boolean;
  }
): void {
  const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
  if (!row) throw new Error('Welt nicht gefunden.');

  const name = patch.name !== undefined ? patch.name.trim() : String(row.name);
  const description =
    patch.description !== undefined ? patch.description.trim() : String(row.description);
  const visibility = patch.visibility ?? (String(row.visibility) as 'public' | 'private');
  const maxPlayers =
    patch.maxPlayers !== undefined
      ? Math.max(2, Math.min(16, Math.round(patch.maxPlayers)))
      : Number(row.max_players);
  const cheatsEnabled =
    patch.cheatsEnabled !== undefined ? (patch.cheatsEnabled ? 1 : 0) : Number(row.cheats_enabled);

  db.prepare(
    `UPDATE worlds SET name = ?, description = ?, visibility = ?, max_players = ?, cheats_enabled = ?
     WHERE id = ?`
  ).run(name, description, visibility, maxPlayers, cheatsEnabled, worldId);
}

export function deleteWorldById(worldId: string): void {
  db.prepare('DELETE FROM worlds WHERE id = ?').run(worldId);
}

export function setWorldMemberRole(worldId: string, targetUserId: string, role: WorldRole): void {
  db.prepare('UPDATE world_members SET role = ? WHERE world_id = ? AND user_id = ?').run(
    role,
    worldId,
    targetUserId
  );
}

export function removeWorldMember(worldId: string, targetUserId: string): void {
  db.prepare('DELETE FROM world_members WHERE world_id = ? AND user_id = ?').run(
    worldId,
    targetUserId
  );
  db.prepare('DELETE FROM world_player_states WHERE world_id = ? AND user_id = ?').run(
    worldId,
    targetUserId
  );
}

export function listWorldMembers(
  worldId: string,
  isUserOnlineInWorld: (userId: string) => boolean
): WorldMemberSummary[] {
  const rows = db
    .prepare(
      `SELECT wm.role, wm.joined_at, u.*, wps.pos_x, wps.pos_z, wps.level
       FROM world_members wm
       JOIN users u ON u.id = wm.user_id
       LEFT JOIN world_player_states wps ON wps.world_id = wm.world_id AND wps.user_id = wm.user_id
       WHERE wm.world_id = ?
       ORDER BY wm.joined_at ASC`
    )
    .all(worldId);

  return rows.map((r) => ({
    userId: String(r.id),
    username: String(r.username),
    displayName: String(r.display_name),
    avatarColor: String(r.avatar_color),
    role: String(r.role) as WorldRole,
    online: isUserOnlineInWorld(String(r.id)),
    joinedAt: Number(r.joined_at),
    lastPos:
      r.pos_x !== null && r.pos_x !== undefined
        ? { x: Number(r.pos_x), z: Number(r.pos_z) }
        : undefined,
    level: r.level !== null && r.level !== undefined ? Number(r.level) : 1,
  }));
}

// ==========================================
// WORLD INVITES
// ==========================================

export function createWorldInvite(
  worldId: string,
  fromUserId: string,
  toUserId: string
): WorldInviteEntry {
  const worldRow = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
  if (!worldRow) throw new Error('Welt nicht gefunden.');
  const toUser = getUserById(toUserId);
  if (!toUser) throw new Error('Empfänger nicht gefunden.');

  const existing = db
    .prepare(
      `SELECT id FROM world_invites WHERE world_id = ? AND to_user_id = ? AND status = 'pending'`
    )
    .get(worldId, toUserId);
  if (existing) {
    throw new Error('Dieser Spieler hat bereits eine offene Einladung für diese Welt.');
  }

  const id = `inv_${crypto.randomUUID()}`;
  const now = Date.now();
  db.prepare(
    `INSERT INTO world_invites (id, world_id, from_user_id, to_user_id, status, created_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`
  ).run(id, worldId, fromUserId, toUserId, now);

  return {
    id,
    worldId,
    worldName: String(worldRow.name),
    previewTheme: String(worldRow.preview_theme) as WorldPreviewTheme,
    fromUser: getUserById(fromUserId)!,
    toUserId,
    status: 'pending',
    createdAt: now,
  };
}

export function listIncomingWorldInvites(userId: string): WorldInviteEntry[] {
  const rows = db
    .prepare(
      `SELECT wi.*, w.name AS world_name, w.preview_theme
       FROM world_invites wi
       JOIN worlds w ON w.id = wi.world_id
       WHERE wi.to_user_id = ? AND wi.status = 'pending'
       ORDER BY wi.created_at DESC`
    )
    .all(userId);
  return rows
    .map((r) => ({
      id: String(r.id),
      worldId: String(r.world_id),
      worldName: String(r.world_name),
      previewTheme: String(r.preview_theme) as WorldPreviewTheme,
      fromUser: getUserById(String(r.from_user_id))!,
      toUserId: String(r.to_user_id),
      status: String(r.status) as WorldInviteEntry['status'],
      createdAt: Number(r.created_at),
    }))
    .filter((i) => Boolean(i.fromUser));
}

export function listPendingInvitesForWorld(
  worldId: string
): { id: string; toUser: UserAccount; createdAt: number }[] {
  const rows = db
    .prepare(
      `SELECT id, to_user_id, created_at FROM world_invites WHERE world_id = ? AND status = 'pending'`
    )
    .all(worldId);
  return rows
    .map((r) => ({
      id: String(r.id),
      toUser: getUserById(String(r.to_user_id))!,
      createdAt: Number(r.created_at),
    }))
    .filter((x) => Boolean(x.toUser));
}

export function respondWorldInvite(
  inviteId: string,
  userId: string,
  accept: boolean
): { worldId: string; accepted: boolean } {
  const row = db.prepare('SELECT * FROM world_invites WHERE id = ?').get(inviteId);
  if (!row) throw new Error('Einladung nicht gefunden.');
  if (String(row.to_user_id) !== userId) throw new Error('Keine Berechtigung.');
  if (String(row.status) !== 'pending') throw new Error('Einladung bereits beantwortet.');

  const status = accept ? 'accepted' : 'declined';
  db.prepare('UPDATE world_invites SET status = ? WHERE id = ?').run(status, inviteId);

  const worldId = String(row.world_id);
  if (accept) {
    ensureWorldMember(worldId, userId, 'mitglied');
  }
  return { worldId, accepted: accept };
}

// ==========================================
// WORLD STATE & PLAYER STATE PERSISTENCE
// ==========================================

export function mergePlayerHouses(
  rawHouses: Partial<Record<string, PlayerHouseState>> | undefined
): Record<string, PlayerHouseState> {
  const base = createInitialPlayerHouses();
  if (!rawHouses) return base;
  for (const [id, def] of Object.entries(base)) {
    const incoming = rawHouses[id];
    const isStarter = Boolean(HOUSE_BY_ID[id]?.isStarterHouse);
    if (incoming) {
      base[id] = {
        ...def,
        ...incoming,
        houseId: id,
        owned: isStarter ? true : Boolean(incoming.owned),
        purchasedAt: isStarter ? (incoming.purchasedAt ?? def.purchasedAt) : incoming.purchasedAt,
        furniture: Array.isArray(incoming.furniture) ? incoming.furniture : [],
        allowedVisitors: Array.isArray(incoming.allowedVisitors) ? incoming.allowedVisitors : [],
        isPublicToWorld: Boolean(incoming.isPublicToWorld),
      };
    }
  }
  return base;
}

export function loadWorldHouses(worldId: string): WorldHouseInstance[] {
  const rows = db
    .prepare(
      `SELECT wps.user_id, wps.houses_json, u.display_name, u.username
       FROM world_player_states wps
       JOIN users u ON u.id = wps.user_id
       WHERE wps.world_id = ?`
    )
    .all(worldId);

  const result: WorldHouseInstance[] = [];
  for (const row of rows) {
    let parsed: Partial<Record<string, PlayerHouseState>> = {};
    try {
      if (row.houses_json) {
        parsed = JSON.parse(String(row.houses_json)) as Partial<Record<string, PlayerHouseState>>;
      }
    } catch {
      parsed = {};
    }
    const merged = mergePlayerHouses(parsed);
    const ownerName = String(row.display_name || row.username || 'Spieler');
    const ownerUserId = String(row.user_id);
    for (const h of Object.values(merged)) {
      if (!h.owned) continue;
      result.push({
        houseId: h.houseId,
        ownerUserId,
        ownerName,
        furniture: h.furniture,
        allowedVisitors: h.allowedVisitors,
        isPublicToWorld: Boolean(h.isPublicToWorld),
      });
    }
  }
  return result;
}

export function loadSharedWorldState(worldId: string): SharedWorldState {
  const row = db
    .prepare('SELECT shared_state_json FROM world_states WHERE world_id = ?')
    .get(worldId);
  if (!row) {
    const w = db.prepare('SELECT city_progress, difficulty FROM worlds WHERE id = ?').get(worldId);
    const fresh = buildInitialSharedWorldState(
      (w ? String(w.city_progress) : 'neu') as CityProgressPreset,
      (w ? String(w.difficulty) : 'normal') as WorldDifficulty
    );
    fresh.worldHouses = loadWorldHouses(worldId);
    saveSharedWorldState(worldId, fresh);
    return fresh;
  }
  const parsed = JSON.parse(String(row.shared_state_json)) as SharedWorldState;
  const defaults = createInitialGameState();
  parsed.npcLoyalty = { ...defaults.npcLoyalty, ...(parsed.npcLoyalty ?? {}) };
  // Always hydrate driveable vehicles strictly from authoritative world_owned_vehicles table.
  parsed.vehicles = buildSpawnedWorldVehicles(worldId);
  parsed.worldHouses = loadWorldHouses(worldId);
  return parsed;
}

export function saveSharedWorldState(worldId: string, shared: SharedWorldState): void {
  const now = Date.now();
  db.prepare(
    `INSERT INTO world_states (world_id, shared_state_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(world_id) DO UPDATE SET shared_state_json = excluded.shared_state_json, updated_at = excluded.updated_at`
  ).run(worldId, JSON.stringify(shared), now);
  db.prepare('UPDATE worlds SET last_played_at = ? WHERE id = ?').run(now, worldId);
}

export function loadOrCreatePlayerWorldState(worldId: string, user: UserAccount): PlayerWorldState {
  const role = getMemberRole(worldId, user.id) ?? 'mitglied';
  const worldRow = db.prepare('SELECT starting_cash, city_progress FROM worlds WHERE id = ?').get(worldId);
  const startCash = worldRow ? Number(worldRow.starting_cash) : 280;
  const cityProgress = (worldRow ? String(worldRow.city_progress) : 'neu') as CityProgressPreset;

  const row = db
    .prepare('SELECT * FROM world_player_states WHERE world_id = ? AND user_id = ?')
    .get(worldId, user.id);
  if (row) {
    const baseQuests = createInitialDistrictQuests(cityProgress);
    let parsedQuests: Partial<Record<DistrictId, DistrictQuestProgress>> = {};
    try {
      if (row.district_progress_json) {
        parsedQuests = JSON.parse(String(row.district_progress_json)) as Partial<
          Record<DistrictId, DistrictQuestProgress>
        >;
      }
    } catch {
      parsedQuests = {};
    }
    const mergedQuests = { ...baseQuests };
    for (const id of DISTRICT_ORDER) {
      if (parsedQuests[id]) {
        const pq = parsedQuests[id]!;
        const isUnlocked = Boolean(pq.unlocked && pq.benzieDefeated);
        mergedQuests[id] = {
          ...baseQuests[id],
          ...pq,
          unlocked: id === 'downtown' ? true : isUnlocked,
          status:
            id === 'downtown' || isUnlocked
              ? 'unlocked'
              : pq.status === 'boss_ready' || pq.status === 'quest_active'
                ? pq.status
                : 'explorable',
        };
      }
    }

    let parsedHouses: Partial<Record<string, PlayerHouseState>> = {};
    try {
      if (row.houses_json) {
        parsedHouses = JSON.parse(String(row.houses_json)) as Partial<Record<string, PlayerHouseState>>;
      }
    } catch {
      parsedHouses = {};
    }

    return {
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarColor: user.avatarColor,
      role,
      x: Number(row.pos_x),
      y: Number(row.pos_y),
      z: Number(row.pos_z),
      yaw: Number(row.yaw),
      cash: Number(row.cash),
      bank: Number(row.bank),
      xp: Number(row.xp),
      level: Number(row.level),
      heat: Number(row.heat),
      wantedStars: Number(row.wanted_stars),
      stamina: Number(row.stamina),
      backpack: JSON.parse(String(row.backpack_json)) as Record<string, number>,
      upgrades: JSON.parse(String(row.upgrades_json)) as Record<string, number>,
      districtQuests: mergedQuests,
      houses: mergePlayerHouses(parsedHouses),
      houseSession: null,
      vehicleId: null,
      ownedVehicles: listWorldOwnedVehicles(worldId, user.id),
    };
  }

  const startLevel = cityProgress === 'voll' ? 4 : cityProgress === 'erweitert' ? 2 : 1;

  const initial: PlayerWorldState = {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarColor: user.avatarColor,
    role,
    x: -13 + (Math.random() - 0.5) * 4,
    y: 0,
    z: -39.6 + (Math.random() - 0.5) * 2,
    yaw: Math.PI / 2 - 0.04,
    cash: startCash,
    bank: Math.round(startCash * 1.5),
    xp: 0,
    level: startLevel,
    heat: 0,
    wantedStars: 0,
    stamina: 100,
    backpack: {},
    upgrades: {},
    districtQuests: createInitialDistrictQuests(cityProgress),
    houses: createInitialPlayerHouses(),
    houseSession: null,
    vehicleId: null,
  };
  savePlayerWorldState(worldId, initial);
  return initial;
}

export function savePlayerWorldState(worldId: string, ps: PlayerWorldState): void {
  const now = Date.now();
  db.prepare(
    `INSERT INTO world_player_states (
      world_id, user_id, pos_x, pos_y, pos_z, yaw,
      cash, bank, xp, level, heat, wanted_stars, stamina,
      backpack_json, upgrades_json, district_progress_json, houses_json, vehicle_id, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(world_id, user_id) DO UPDATE SET
      pos_x = excluded.pos_x,
      pos_y = excluded.pos_y,
      pos_z = excluded.pos_z,
      yaw = excluded.yaw,
      cash = excluded.cash,
      bank = excluded.bank,
      xp = excluded.xp,
      level = excluded.level,
      heat = excluded.heat,
      wanted_stars = excluded.wanted_stars,
      stamina = excluded.stamina,
      backpack_json = excluded.backpack_json,
      upgrades_json = excluded.upgrades_json,
      district_progress_json = excluded.district_progress_json,
      houses_json = excluded.houses_json,
      vehicle_id = excluded.vehicle_id,
      updated_at = excluded.updated_at`
  ).run(
    worldId,
    ps.userId,
    ps.x,
    ps.y,
    ps.z,
    ps.yaw,
    ps.cash,
    ps.bank,
    ps.xp,
    ps.level,
    ps.heat,
    ps.wantedStars,
    ps.stamina,
    JSON.stringify(ps.backpack),
    JSON.stringify(ps.upgrades),
    JSON.stringify(ps.districtQuests ?? createInitialDistrictQuests('neu')),
    JSON.stringify(ps.houses ?? createInitialPlayerHouses()),
    ps.vehicleId,
    now
  );
}

export function resetWorldData(worldId: string): SharedWorldState {
  const w = db.prepare('SELECT city_progress, difficulty, starting_cash FROM worlds WHERE id = ?').get(worldId);
  if (!w) throw new Error('Welt nicht gefunden.');
  const fresh = buildInitialSharedWorldState(
    String(w.city_progress) as CityProgressPreset,
    String(w.difficulty) as WorldDifficulty
  );
  saveSharedWorldState(worldId, fresh);
  db.prepare('DELETE FROM world_player_states WHERE world_id = ?').run(worldId);
  db.prepare('DELETE FROM world_chat WHERE world_id = ?').run(worldId);
  return fresh;
}

export function listWorldChat(worldId: string, limit = 40): ChatMessageEntry[] {
  const rows = db
    .prepare('SELECT * FROM world_chat WHERE world_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(worldId, limit);
  return rows
    .reverse()
    .map((r) => ({
      id: String(r.id),
      worldId: String(r.world_id),
      userId: String(r.user_id),
      username: String(r.username),
      role: String(r.role) as ChatMessageEntry['role'],
      message: String(r.message),
      createdAt: Number(r.created_at),
    }));
}

export function insertWorldChat(entry: ChatMessageEntry): void {
  db.prepare(
    `INSERT INTO world_chat (id, world_id, user_id, username, role, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(entry.id, entry.worldId, entry.userId, entry.username, entry.role, entry.message, entry.createdAt);
}

function extractSlotMeta(row: Record<string, unknown>, slotIndex: number): SaveSlotMeta {
  try {
    const parsed = JSON.parse(String(row.state_json)) as Partial<GameState>;
    const cash = Number(parsed.cash ?? 0);
    const bank = Number(parsed.bank ?? 0);
    const level = Number(parsed.level ?? 1);
    const district: DistrictId = (parsed.playerPosition?.district ?? 'downtown') as DistrictId;
    let unlockedCount = 1;
    if (parsed.districtQuests) {
      unlockedCount = Object.values(parsed.districtQuests).filter((q) => q.unlocked).length;
    }
    let housesCount = 1;
    if (parsed.houses) {
      housesCount = Object.values(parsed.houses).filter((h) => h.owned).length;
    }
    return {
      slotIndex,
      name: String(row.name || `Speicherplatz ${slotIndex}`),
      updatedAt: Number(row.updated_at),
      playTimeSec: Number(row.play_time_sec ?? parsed.playTimeSec ?? 0),
      level,
      cash,
      bank,
      district,
      unlockedDistrictsCount: Math.max(1, unlockedCount),
      ownedHousesCount: Math.max(1, housesCount),
      hasData: true,
    };
  } catch {
    return {
      slotIndex,
      name: String(row.name || `Speicherplatz ${slotIndex}`),
      updatedAt: Number(row.updated_at),
      playTimeSec: Number(row.play_time_sec ?? 0),
      level: 1,
      cash: 0,
      bank: 0,
      district: 'downtown',
      unlockedDistrictsCount: 1,
      ownedHousesCount: 1,
      hasData: true,
    };
  }
}

export function listSoloSaveSlots(userId = 'local'): SaveSlotMeta[] {
  const result: SaveSlotMeta[] = [];
  for (let slot = 1; slot <= 3; slot++) {
    const row = db
      .prepare('SELECT * FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
      .get(userId, slot) as Record<string, unknown> | undefined;
    if (row) {
      result.push(extractSlotMeta(row, slot));
    } else {
      result.push({
        slotIndex: slot,
        name: `Speicherplatz ${slot}`,
        updatedAt: 0,
        playTimeSec: 0,
        level: 1,
        cash: 0,
        bank: 0,
        district: 'downtown',
        unlockedDistrictsCount: 0,
        ownedHousesCount: 0,
        hasData: false,
      });
    }
  }
  return result;
}

export function getSoloSaveSlot(
  slotIndex: number,
  userId = 'local'
): { meta: SaveSlotMeta; state: GameState } | null {
  const row = db
    .prepare('SELECT * FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
    .get(userId, slotIndex) as Record<string, unknown> | undefined;
  if (!row) return null;
  const meta = extractSlotMeta(row, slotIndex);
  try {
    const state = JSON.parse(String(row.state_json)) as GameState;
    return { meta, state };
  } catch {
    return null;
  }
}

export function saveSoloSaveSlot(
  slotIndex: number,
  name: string,
  state: GameState,
  playTimeSec = 0,
  userId = 'local'
): SaveSlotMeta {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  const id = `slot_${userId}_${safeSlot}`;
  const now = Date.now();
  const stateJson = JSON.stringify({ ...state, lastSavedAt: now });

  // Backup existing slot state if present
  const existing = db
    .prepare('SELECT state_json FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
    .get(userId, safeSlot) as { state_json?: string } | undefined;
  if (existing?.state_json) {
    const backupId = `bkp_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO solo_save_backups (id, slot_id, state_json, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(backupId, id, existing.state_json, now);

    // Prune older backups beyond 5 per slot (strictly parameterized)
    db.prepare(
      `DELETE FROM solo_save_backups
       WHERE id IN (
         SELECT id FROM solo_save_backups
         WHERE slot_id = ?
         ORDER BY created_at DESC
         LIMIT -1 OFFSET 5
       )`
    ).run(id);
  }

  db.prepare(
    `INSERT INTO solo_save_slots (id, user_id, slot_index, name, state_json, play_time_sec, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, slot_index) DO UPDATE SET
       name = excluded.name,
       state_json = excluded.state_json,
       play_time_sec = excluded.play_time_sec,
       updated_at = excluded.updated_at`
  ).run(id, userId, safeSlot, name || `Speicherplatz ${safeSlot}`, stateJson, playTimeSec, now, now);

  const row = db
    .prepare('SELECT * FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
    .get(userId, safeSlot) as Record<string, unknown>;
  return extractSlotMeta(row, safeSlot);
}

export function renameSoloSaveSlot(slotIndex: number, newName: string, userId = 'local'): boolean {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  const cleanName = newName.trim() || `Speicherplatz ${safeSlot}`;
  const res = db
    .prepare('UPDATE solo_save_slots SET name = ?, updated_at = ? WHERE user_id = ? AND slot_index = ?')
    .run(cleanName, Date.now(), userId, safeSlot);
  return res.changes > 0;
}

export function deleteSoloSaveSlot(slotIndex: number, userId = 'local'): boolean {
  const safeSlot = Math.max(1, Math.min(3, Math.round(slotIndex)));
  // Backup before deleting
  const existing = db
    .prepare('SELECT id, state_json FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
    .get(userId, safeSlot) as { id?: string; state_json?: string } | undefined;
  if (existing?.state_json && existing.id) {
    db.prepare(
      `INSERT INTO solo_save_backups (id, slot_id, state_json, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(`del_bkp_${crypto.randomUUID()}`, existing.id, existing.state_json, Date.now());
  }

  const res = db
    .prepare('DELETE FROM solo_save_slots WHERE user_id = ? AND slot_index = ?')
    .run(userId, safeSlot);
  return res.changes > 0;
}

// ==========================================
// SERVER-AUTHORITATIVE VEHICLE OWNERSHIP DB
// ==========================================

export function pruneExpiredVehiclePermissions(worldId: string, now = Date.now()): {
  vehicleId: string;
  granteeUserId: string;
}[] {
  const expired = db
    .prepare(
      `SELECT vehicle_id, grantee_user_id
       FROM world_vehicle_permissions
       WHERE world_id = ? AND expires_at IS NOT NULL AND expires_at <= ?`
    )
    .all(worldId, now) as { vehicle_id: string; grantee_user_id: string }[];

  if (expired.length > 0) {
    db.prepare(
      `DELETE FROM world_vehicle_permissions
       WHERE world_id = ? AND expires_at IS NOT NULL AND expires_at <= ?`
    ).run(worldId, now);
  }
  return expired.map((r) => ({
    vehicleId: String(r.vehicle_id),
    granteeUserId: String(r.grantee_user_id),
  }));
}

function listVehiclePermissionsByVehicle(worldId: string, now = Date.now()): Map<string, VehicleKeyPermission[]> {
  pruneExpiredVehiclePermissions(worldId, now);
  const rows = db
    .prepare(
      `SELECT p.id, p.vehicle_id, p.grantee_user_id, p.can_drive, p.expires_at, p.created_at,
              u.display_name, u.username
       FROM world_vehicle_permissions p
       JOIN users u ON u.id = p.grantee_user_id
       WHERE p.world_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(worldId) as Record<string, unknown>[];

  const map = new Map<string, VehicleKeyPermission[]>();
  for (const r of rows) {
    const vid = String(r.vehicle_id);
    const list = map.get(vid) ?? [];
    list.push({
      id: String(r.id),
      vehicleId: vid,
      granteeUserId: String(r.grantee_user_id),
      granteeName: String(r.display_name || r.username || 'Spieler'),
      canDrive: Number(r.can_drive) === 1,
      expiresAt: r.expires_at === null || r.expires_at === undefined ? null : Number(r.expires_at),
      createdAt: Number(r.created_at),
    });
    map.set(vid, list);
  }
  return map;
}

export function listWorldOwnedVehicles(worldId: string, ownerUserId?: string): OwnedVehicleRecord[] {
  const permsByVeh = listVehiclePermissionsByVehicle(worldId);
  const rows = ownerUserId
    ? (db
        .prepare(
          `SELECT v.*, u.display_name AS owner_display_name, u.username AS owner_username
           FROM world_owned_vehicles v
           JOIN users u ON u.id = v.owner_user_id
           WHERE v.world_id = ? AND v.owner_user_id = ?
           ORDER BY v.purchased_at DESC`
        )
        .all(worldId, ownerUserId) as Record<string, unknown>[])
    : (db
        .prepare(
          `SELECT v.*, u.display_name AS owner_display_name, u.username AS owner_username
           FROM world_owned_vehicles v
           JOIN users u ON u.id = v.owner_user_id
           WHERE v.world_id = ?
           ORDER BY v.purchased_at DESC`
        )
        .all(worldId) as Record<string, unknown>[]);

  return rows.map((r) => {
    const id = String(r.id);
    return {
      id,
      catalogId: String(r.catalog_id),
      name: String(r.name),
      model: normalizeCatalogModel(String(r.model)),
      ownerUserId: String(r.owner_user_id),
      ownerName: String(r.owner_display_name || r.owner_username || 'Besitzer'),
      color: String(r.color),
      condition: Number(r.condition),
      plate: String(r.plate),
      keyCode: String(r.key_code),
      isSpawned: Number(r.is_spawned) === 1,
      posX: Number(r.pos_x),
      posZ: Number(r.pos_z),
      yaw: Number(r.yaw),
      purchasedAt: Number(r.purchased_at),
      permissions: permsByVeh.get(id) ?? [],
    };
  });
}

export function getOwnedVehicleById(worldId: string, vehicleId: string): OwnedVehicleRecord | null {
  const row = db
    .prepare(
      `SELECT v.*, u.display_name AS owner_display_name, u.username AS owner_username
       FROM world_owned_vehicles v
       JOIN users u ON u.id = v.owner_user_id
       WHERE v.world_id = ? AND v.id = ?`
    )
    .get(worldId, vehicleId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const permsByVeh = listVehiclePermissionsByVehicle(worldId);
  const id = String(row.id);
  return {
    id,
    catalogId: String(row.catalog_id),
    name: String(row.name),
    model: normalizeCatalogModel(String(row.model)),
    ownerUserId: String(row.owner_user_id),
    ownerName: String(row.owner_display_name || row.owner_username || 'Besitzer'),
    color: String(row.color),
    condition: Number(row.condition),
    plate: String(row.plate),
    keyCode: String(row.key_code),
    isSpawned: Number(row.is_spawned) === 1,
    posX: Number(row.pos_x),
    posZ: Number(row.pos_z),
    yaw: Number(row.yaw),
    purchasedAt: Number(row.purchased_at),
    permissions: permsByVeh.get(id) ?? [],
  };
}

export function createOwnedVehicle(
  worldId: string,
  rec: Omit<OwnedVehicleRecord, 'permissions'>
): OwnedVehicleRecord {
  db.prepare(
    `INSERT INTO world_owned_vehicles (
      id, world_id, owner_user_id, catalog_id, name, model, color, condition,
      plate, key_code, is_spawned, pos_x, pos_z, yaw, purchased_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    rec.id,
    worldId,
    rec.ownerUserId,
    rec.catalogId,
    rec.name,
    rec.model,
    rec.color,
    rec.condition,
    rec.plate,
    rec.keyCode,
    rec.isSpawned ? 1 : 0,
    rec.posX,
    rec.posZ,
    rec.yaw,
    rec.purchasedAt
  );
  return { ...rec, permissions: [] };
}

export function updateOwnedVehicle(
  worldId: string,
  vehicleId: string,
  patch: {
    color?: string;
    condition?: number;
    isSpawned?: boolean;
    posX?: number;
    posZ?: number;
    yaw?: number;
  }
): void {
  const fields: string[] = [];
  const params: (string | number)[] = [];
  if (patch.color !== undefined) {
    fields.push('color = ?');
    params.push(patch.color);
  }
  if (patch.condition !== undefined) {
    fields.push('condition = ?');
    params.push(Math.max(0, Math.min(100, patch.condition)));
  }
  if (patch.isSpawned !== undefined) {
    fields.push('is_spawned = ?');
    params.push(patch.isSpawned ? 1 : 0);
  }
  if (patch.posX !== undefined) {
    fields.push('pos_x = ?');
    params.push(patch.posX);
  }
  if (patch.posZ !== undefined) {
    fields.push('pos_z = ?');
    params.push(patch.posZ);
  }
  if (patch.yaw !== undefined) {
    fields.push('yaw = ?');
    params.push(patch.yaw);
  }
  if (fields.length === 0) return;
  params.push(worldId, vehicleId);
  db.prepare(`UPDATE world_owned_vehicles SET ${fields.join(', ')} WHERE world_id = ? AND id = ?`).run(
    ...params
  );
}

export function deleteOwnedVehicle(worldId: string, vehicleId: string): boolean {
  const res = db
    .prepare('DELETE FROM world_owned_vehicles WHERE world_id = ? AND id = ?')
    .run(worldId, vehicleId);
  return res.changes > 0;
}

export function grantVehiclePermission(
  worldId: string,
  vehicleId: string,
  ownerUserId: string,
  granteeUserId: string,
  durationMs: number | null
): VehicleKeyPermission {
  const now = Date.now();
  const expiresAt = durationMs === null ? null : now + Math.max(1000, durationMs);
  const id = `vperm_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO world_vehicle_permissions (
      id, world_id, vehicle_id, owner_user_id, grantee_user_id, can_drive, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(vehicle_id, grantee_user_id) DO UPDATE SET
      can_drive = 1,
      expires_at = excluded.expires_at,
      created_at = excluded.created_at`
  ).run(id, worldId, vehicleId, ownerUserId, granteeUserId, expiresAt, now);

  const u = getUserById(granteeUserId);
  return {
    id,
    vehicleId,
    granteeUserId,
    granteeName: u?.displayName ?? u?.username ?? 'Spieler',
    canDrive: true,
    expiresAt,
    createdAt: now,
  };
}

export function revokeVehiclePermission(
  worldId: string,
  vehicleId: string,
  granteeUserId: string
): boolean {
  const res = db
    .prepare(
      `DELETE FROM world_vehicle_permissions
       WHERE world_id = ? AND vehicle_id = ? AND grantee_user_id = ?`
    )
    .run(worldId, vehicleId, granteeUserId);
  return res.changes > 0;
}

export function buildSpawnedWorldVehicles(
  worldId: string,
  liveDrivers?: Map<string, { driverUserId: string | null; driverName: string | null; x?: number; z?: number; yaw?: number }>
): WorldVehicleState[] {
  const all = listWorldOwnedVehicles(worldId);
  return all
    .filter((v) => v.isSpawned)
    .map((v) => {
      const cat = VEHICLE_CATALOG_BY_ID[v.catalogId];
      const stats = cat
        ? { topSpeed: cat.topSpeed, acceleration: cat.acceleration, handling: cat.handling }
        : resolveVehicleStats(v.model);
      const live = liveDrivers?.get(v.id);
      return {
        id: v.id,
        catalogId: v.catalogId,
        name: v.name,
        model: v.model,
        color: v.color,
        x: live?.x ?? v.posX,
        z: live?.z ?? v.posZ,
        yaw: live?.yaw ?? v.yaw,
        driverUserId: live?.driverUserId ?? null,
        driverName: live?.driverName ?? null,
        ownerUserId: v.ownerUserId,
        ownerName: v.ownerName,
        condition: v.condition,
        plate: v.plate,
        keyCode: v.keyCode,
        isSpawned: true,
        topSpeed: stats.topSpeed,
        acceleration: stats.acceleration,
        handling: stats.handling,
        permissions: v.permissions,
        purchasedAt: v.purchasedAt,
      };
    });
}

// Keep unused import guard clean if needed
export { DISTRICTS, PROPERTIES };
