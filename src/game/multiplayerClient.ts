import { p2pManager } from './p2pMultiplayer';
import { listSavedP2PWorldSummaries } from './p2pWorldEngine';
import type {
  ChatMessageEntry,
  CityProgressPreset,
  FriendEntry,
  FriendRequestEntry,
  PlayerWorldState,
  RemotePlayerPresence,
  SharedWorldState,
  TradeOfferPayload,
  UserAccount,
  WorldActionPayload,
  WorldDifficulty,
  WorldInviteEntry,
  WorldLobbySnapshot,
  WorldPreviewTheme,
  WorldRole,
  WorldSummary,
  WorldVehicleState,
} from './multiplayerTypes.ts';

const ACCOUNTS_KEY = 'syndicat_i_accounts_v2';
const ACTIVE_USER_KEY = 'syndicat_i_user';
const ACTIVE_TOKEN_KEY = 'syndicat_i_token';
const AVATAR_COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

interface StoredAccount {
  user: UserAccount;
  salt: string;
  passwordHash: string;
}

function generateId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    }
  } catch {
    // Fallback below
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback for non-secure contexts
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}

function readAccounts(): Record<string, StoredAccount> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredAccount>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAccounts(map: Record<string, StoredAccount>): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    throw new Error('Lokaler Speicher ist voll oder blockiert.');
  }
}

interface SocketCompat {
  readonly connected: boolean;
  on: (event: string, cb: (...args: any[]) => void) => void;
  off: (event: string, cb: (...args: any[]) => void) => void;
  emit: (event: string, payload?: any, ack?: (res?: any) => void) => void;
  disconnect: () => void;
}

class MultiplayerClient {
  private token = '';
  private currentUser: UserAccount | null = null;
  private readonly socketShim: SocketCompat;

  constructor() {
    this.socketShim = {
      get connected() {
        return p2pManager.isConnected();
      },
      on: (event: string, cb: (...args: any[]) => void) => {
        p2pManager.on(event, cb);
      },
      off: (event: string, cb: (...args: any[]) => void) => {
        p2pManager.off(event, cb);
      },
      emit: (event: string, payload?: any, ack?: (res?: any) => void) => {
        if (event === 'world:join' && payload?.worldId) {
          this.joinWorldSocket(String(payload.worldId))
            .then(() => ack?.({ ok: true }))
            .catch((err) => ack?.({ ok: false, error: err instanceof Error ? err.message : 'Fehler' }));
        } else if (event === 'player:move' && payload) {
          p2pManager.sendTransform(payload.x, payload.y, payload.z, payload.yaw, payload.moving, payload.stamina);
        } else if (event === 'world:action' && payload) {
          p2pManager.sendAction(payload);
        } else if (event === 'chat:send' && payload?.message) {
          p2pManager.sendChat(String(payload.message));
        }
      },
      disconnect: () => {
        p2pManager.leaveWorld();
      },
    };

    try {
      const savedUser = localStorage.getItem(ACTIVE_USER_KEY);
      const savedToken = localStorage.getItem(ACTIVE_TOKEN_KEY);
      if (savedUser) {
        const parsed = JSON.parse(savedUser) as UserAccount;
        if (parsed?.id && parsed?.username) {
          this.currentUser = parsed;
          this.token = savedToken || `p2p_${parsed.id}`;
          p2pManager.setUser(parsed);
        }
      }
    } catch {
      // Ignore corrupt local profile
    }
  }

  setToken(token: string): void {
    this.token = token;
  }

  getToken(): string {
    return this.token;
  }

  getCurrentUser(): UserAccount | null {
    return this.currentUser;
  }

  // Local browser account store (no backend server required)
  async register(username: string, displayName: string, password: string): Promise<{ token: string; user: UserAccount }> {
    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplay = (displayName || username).trim().slice(0, 28);
    if (cleanUsername.length < 3) {
      throw new Error('Der Spielername muss mindestens 3 Zeichen lang sein.');
    }
    if (!password || password.length < 4) {
      throw new Error('Das Passwort muss mindestens 4 Zeichen lang sein.');
    }

    const accounts = readAccounts();
    if (accounts[cleanUsername]) {
      throw new Error(`Der Spielername „${username.trim()}“ existiert in diesem Browser bereits.`);
    }

    const salt = generateId('slt');
    const passwordHash = await hashPassword(password, salt);
    const user: UserAccount = {
      id: generateId('usr'),
      username: cleanUsername,
      displayName: cleanDisplay,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      bio: 'Peer-to-Peer Spieler',
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
      online: true,
    };

    accounts[cleanUsername] = { user, salt, passwordHash };
    writeAccounts(accounts);

    this.currentUser = user;
    this.token = `p2p_${user.id}`;
    p2pManager.setUser(user);
    try {
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(user));
      localStorage.setItem(ACTIVE_TOKEN_KEY, this.token);
    } catch {
      // Ignore
    }
    return { token: this.token, user };
  }

  async login(username: string, password: string): Promise<{ token: string; user: UserAccount }> {
    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3) {
      throw new Error('Bitte einen gültigen Spielernamen eingeben.');
    }
    if (!password || password.length < 4) {
      throw new Error('Bitte dein Passwort eingeben.');
    }

    const accounts = readAccounts();
    const existing = accounts[cleanUsername];

    if (existing) {
      const checkHash = await hashPassword(password, existing.salt);
      if (checkHash !== existing.passwordHash) {
        throw new Error('Falsches Passwort für dieses lokale Konto.');
      }
      existing.user.lastSeenAt = Date.now();
      existing.user.online = true;
      writeAccounts(accounts);
      this.currentUser = existing.user;
    } else {
      // Legacy profile migration (if created before v2 account store)
      let migrated: UserAccount | null = null;
      try {
        const legacyRaw = localStorage.getItem(ACTIVE_USER_KEY);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw) as UserAccount;
          if (parsed?.username?.toLowerCase() === cleanUsername) {
            migrated = { ...parsed, lastSeenAt: Date.now(), online: true };
          }
        }
      } catch {
        // Ignore
      }
      if (!migrated) {
        throw new Error('Konto nicht gefunden. Bitte erstelle zuerst unter „Konto erstellen“ ein Profil.');
      }
      const salt = generateId('slt');
      const passwordHash = await hashPassword(password, salt);
      accounts[cleanUsername] = { user: migrated, salt, passwordHash };
      writeAccounts(accounts);
      this.currentUser = migrated;
    }

    this.token = `p2p_${this.currentUser.id}`;
    p2pManager.setUser(this.currentUser);
    try {
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(this.currentUser));
      localStorage.setItem(ACTIVE_TOKEN_KEY, this.token);
    } catch {
      // Ignore
    }
    return { token: this.token, user: this.currentUser };
  }

  async logout(): Promise<void> {
    p2pManager.leaveWorld();
    p2pManager.setUser(null);
    this.token = '';
    this.currentUser = null;
    try {
      localStorage.removeItem(ACTIVE_TOKEN_KEY);
    } catch {
      // Ignore
    }
  }

  // Friends & Invites (no fake users; peer-to-peer invites work via 6-character world code)
  async searchUsers(query: string): Promise<UserAccount[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const accounts = readAccounts();
    return Object.values(accounts)
      .map((a) => a.user)
      .filter(
        (u) =>
          u.id !== this.currentUser?.id &&
          (u.username.includes(q) || u.displayName.toLowerCase().includes(q))
      );
  }

  async getFriends(): Promise<{
    friends: FriendEntry[];
    incoming: FriendRequestEntry[];
    outgoing: FriendRequestEntry[];
  }> {
    return { friends: [], incoming: [], outgoing: [] };
  }

  async sendFriendRequest(_username: string): Promise<FriendRequestEntry> {
    throw new Error('Im serverlosen P2P-Modus erfolgt das Beitreten direkt über den 6-stelligen Einladungscode.');
  }

  async respondFriendRequest(_requestId: string, _accept: boolean): Promise<{ accepted: boolean }> {
    return { accepted: false };
  }

  async getInvites(): Promise<WorldInviteEntry[]> {
    return [];
  }

  async respondInvite(_inviteId: string, _accept: boolean): Promise<{ worldId: string; accepted: boolean }> {
    throw new Error('Bitte nutze den 6-stelligen Einladungscode der Welt.');
  }

  // Worlds (Host-Local Persistence + WebRTC P2P Discovery)
  async getMyWorlds(): Promise<WorldSummary[]> {
    const all = listSavedP2PWorldSummaries();
    const uid = this.currentUser?.id;
    const activeWid = p2pManager.getActiveWorldId();
    return all
      .filter((w) => !uid || w.ownerId === uid)
      .map((w) => ({
        ...w,
        myRole: w.ownerId === uid ? 'besitzer' : w.myRole,
        isOnline: w.id === activeWid,
      }));
  }

  async getPublicWorlds(): Promise<WorldSummary[]> {
    return p2pManager.getPublicWorlds();
  }

  async createWorld(payload: {
    name: string;
    description: string;
    visibility: 'public' | 'private';
    maxPlayers: number;
    difficulty: WorldDifficulty;
    startingCash: number;
    cityProgress: CityProgressPreset;
    cheatsEnabled: boolean;
    previewTheme: WorldPreviewTheme;
  }): Promise<WorldSummary> {
    return p2pManager.createWorld(payload);
  }

  async joinWorldByCode(code: string): Promise<WorldSummary> {
    return p2pManager.joinWorldByCode(code);
  }

  async getWorldLobby(worldId: string): Promise<WorldLobbySnapshot> {
    return p2pManager.getWorldLobby(worldId);
  }

  async updateWorld(
    worldId: string,
    patch: {
      name?: string;
      description?: string;
      visibility?: 'public' | 'private';
      maxPlayers?: number;
      cheatsEnabled?: boolean;
    }
  ): Promise<WorldSummary> {
    const updated = p2pManager.updateWorldSettings(worldId, patch);
    if (!updated) {
      throw new Error('Nur der Weltbesitzer kann diese Einstellungen ändern.');
    }
    return updated;
  }

  async deleteWorld(worldId: string): Promise<void> {
    p2pManager.deleteWorld(worldId);
  }

  async resetWorld(worldId: string): Promise<{ sharedState: SharedWorldState }> {
    const shared = p2pManager.resetWorld(worldId);
    if (!shared) {
      throw new Error('Nur der Weltbesitzer kann die Welt zurücksetzen.');
    }
    return { sharedState: shared };
  }

  async inviteToWorld(_worldId: string, _target: { userId?: string; username?: string }): Promise<WorldInviteEntry> {
    throw new Error('Teile den 6-stelligen Einladungscode oben in der Lobby mit deinen Freunden.');
  }

  async setMemberRole(_worldId: string, targetUserId: string, role: WorldRole): Promise<void> {
    const ok = p2pManager.setMemberRole(targetUserId, role);
    if (!ok) {
      throw new Error('Rolle konnte nicht geändert werden (nur Host mit aktiver Welt).');
    }
  }

  async kickMember(_worldId: string, targetUserId: string): Promise<void> {
    const ok = p2pManager.kickMember(targetUserId);
    if (!ok) {
      throw new Error('Spieler konnte nicht entfernt werden (nur Host mit aktiver Welt).');
    }
  }

  // Persistent Socket-like compatibility shim backed by real WebRTC DataChannels
  connectSocket(): SocketCompat {
    return this.socketShim;
  }

  getSocket(): SocketCompat {
    return this.socketShim;
  }

  disconnectSocket(): void {
    p2pManager.leaveWorld();
  }

  async joinWorldSocket(worldId: string): Promise<void> {
    if (p2pManager.getActiveWorldId() === worldId && p2pManager.isConnected()) {
      p2pManager.reemitActiveSession();
      return;
    }
    await p2pManager.hostWorld(worldId);
  }

  leaveWorldSocket(): void {
    p2pManager.leaveWorld();
  }

  sendPlayerMove(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    stamina: number;
    moving: boolean;
  }): void {
    p2pManager.sendTransform(payload.x, payload.y, payload.z, payload.yaw, payload.moving, payload.stamina);
  }

  sendWorldAction(action: WorldActionPayload): void {
    p2pManager.sendAction(action);
  }

  enterVehicle(vehicleId: string): Promise<{ ok: boolean; error?: string; vehicle?: WorldVehicleState }> {
    return p2pManager.enterVehicle(vehicleId);
  }

  exitVehicle(x?: number, z?: number): void {
    p2pManager.exitVehicle(x, z);
  }

  sendVehicleMove(payload: { vehicleId: string; x: number; z: number; yaw: number }): void {
    p2pManager.sendVehicleMove(payload);
  }

  sendChatMessage(message: string): void {
    p2pManager.sendChat(message);
  }

  sendTradeOffer(payload: {
    toUserId: string;
    offerItemId: string | null;
    offerQty: number;
    offerCash: number;
    requestItemId: string | null;
    requestQty: number;
    requestCash: number;
  }): void {
    p2pManager.sendTradeOffer(payload);
  }

  respondTradeOffer(tradeId: string, accept: boolean): void {
    p2pManager.respondTradeOffer(tradeId, accept);
  }

  getConnectionStatusLabel(): string {
    return p2pManager.getStatusLabel();
  }
}

export const multiplayerClient = new MultiplayerClient();

export type {
  ChatMessageEntry,
  FriendEntry,
  FriendRequestEntry,
  PlayerWorldState,
  RemotePlayerPresence,
  SharedWorldState,
  TradeOfferPayload,
  UserAccount,
  WorldInviteEntry,
  WorldLobbySnapshot,
  WorldSummary,
};
