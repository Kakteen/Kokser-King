import { io, type Socket } from 'socket.io-client';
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
} from './multiplayerTypes.ts';

class MultiplayerClient {
  private token = '';
  private socket: Socket | null = null;

  setToken(token: string): void {
    this.token = token;
  }

  getToken(): string {
    return this.token;
  }

  private async request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Fehler (${res.status})`);
    }
    return data as T;
  }

  // Auth
  async register(username: string, displayName: string, password: string): Promise<{ token: string; user: UserAccount }> {
    const res = await this.request<{ token: string; user: UserAccount }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, displayName, password }),
    });
    this.token = res.token;
    return res;
  }

  async login(username: string, password: string): Promise<{ token: string; user: UserAccount }> {
    const res = await this.request<{ token: string; user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    this.token = res.token;
    return res;
  }

  async logout(): Promise<void> {
    if (this.token) {
      await this.request('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    this.token = '';
    this.disconnectSocket();
  }

  // Friends & Invites
  async searchUsers(query: string): Promise<UserAccount[]> {
    const res = await this.request<{ users: UserAccount[] }>(`/api/users/search?q=${encodeURIComponent(query)}`);
    return res.users;
  }

  async getFriends(): Promise<{
    friends: FriendEntry[];
    incoming: FriendRequestEntry[];
    outgoing: FriendRequestEntry[];
  }> {
    return this.request('/api/friends');
  }

  async sendFriendRequest(username: string): Promise<FriendRequestEntry> {
    const res = await this.request<{ request: FriendRequestEntry }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
    return res.request;
  }

  async respondFriendRequest(requestId: string, accept: boolean): Promise<{ accepted: boolean }> {
    return this.request('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, accept }),
    });
  }

  async getInvites(): Promise<WorldInviteEntry[]> {
    const res = await this.request<{ invites: WorldInviteEntry[] }>('/api/invites');
    return res.invites;
  }

  async respondInvite(inviteId: string, accept: boolean): Promise<{ worldId: string; accepted: boolean }> {
    return this.request('/api/invites/respond', {
      method: 'POST',
      body: JSON.stringify({ inviteId, accept }),
    });
  }

  // Worlds
  async getMyWorlds(): Promise<WorldSummary[]> {
    const res = await this.request<{ worlds: WorldSummary[] }>('/api/worlds/mine');
    return res.worlds;
  }

  async getPublicWorlds(): Promise<WorldSummary[]> {
    const res = await this.request<{ worlds: WorldSummary[] }>('/api/worlds/public');
    return res.worlds;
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
    const res = await this.request<{ world: WorldSummary }>('/api/worlds', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.world;
  }

  async joinWorldByCode(code: string): Promise<WorldSummary> {
    const res = await this.request<{ world: WorldSummary }>('/api/worlds/join-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    return res.world;
  }

  async getWorldLobby(worldId: string): Promise<WorldLobbySnapshot> {
    return this.request(`/api/worlds/${encodeURIComponent(worldId)}/lobby`);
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
    const res = await this.request<{ world: WorldSummary }>(`/api/worlds/${encodeURIComponent(worldId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.world;
  }

  async deleteWorld(worldId: string): Promise<void> {
    await this.request(`/api/worlds/${encodeURIComponent(worldId)}`, { method: 'DELETE' });
  }

  async resetWorld(worldId: string): Promise<{ sharedState: SharedWorldState }> {
    return this.request(`/api/worlds/${encodeURIComponent(worldId)}/reset`, { method: 'POST' });
  }

  async inviteToWorld(worldId: string, target: { userId?: string; username?: string }): Promise<WorldInviteEntry> {
    const res = await this.request<{ invite: WorldInviteEntry }>(
      `/api/worlds/${encodeURIComponent(worldId)}/invite`,
      {
        method: 'POST',
        body: JSON.stringify(target),
      }
    );
    return res.invite;
  }

  async setMemberRole(worldId: string, targetUserId: string, role: WorldRole): Promise<void> {
    await this.request(
      `/api/worlds/${encodeURIComponent(worldId)}/members/${encodeURIComponent(targetUserId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }
    );
  }

  async kickMember(worldId: string, targetUserId: string): Promise<void> {
    await this.request(
      `/api/worlds/${encodeURIComponent(worldId)}/members/${encodeURIComponent(targetUserId)}`,
      {
        method: 'DELETE',
      }
    );
  }

  // Socket.IO Real-Time Layer
  connectSocket(): Socket {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }
    if (this.socket) {
      this.socket.disconnect();
    }
    this.socket = io({
      auth: { token: this.token },
      transports: ['websocket', 'polling'],
    });
    return this.socket;
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  disconnectSocket(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinWorldSocket(worldId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const sock = this.connectSocket();
      sock.emit('world:join', { worldId }, (res?: { ok?: boolean; error?: string }) => {
        if (res?.error) reject(new Error(res.error));
        else resolve();
      });
    });
  }

  leaveWorldSocket(): void {
    this.socket?.emit('world:leave');
  }

  sendPlayerMove(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    stamina: number;
    moving: boolean;
  }): void {
    this.socket?.emit('player:move', payload);
  }

  sendWorldAction(action: WorldActionPayload): void {
    this.socket?.emit('world:action', action);
  }

  enterVehicle(vehicleId: string): void {
    this.socket?.emit('vehicle:enter', { vehicleId });
  }

  exitVehicle(x?: number, z?: number): void {
    this.socket?.emit('vehicle:exit', { x, z });
  }

  sendVehicleMove(payload: { vehicleId: string; x: number; z: number; yaw: number }): void {
    this.socket?.emit('vehicle:move', payload);
  }

  sendChatMessage(message: string): void {
    this.socket?.emit('chat:send', { message });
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
    this.socket?.emit('trade:offer', payload);
  }

  respondTradeOffer(tradeId: string, accept: boolean): void {
    this.socket?.emit('trade:respond', { tradeId, accept });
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
