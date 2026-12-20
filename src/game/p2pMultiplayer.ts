import PeerImport, { type DataConnection, type Peer } from 'peerjs';

const PeerCtor: typeof Peer =
  typeof PeerImport === 'function'
    ? PeerImport
    : ((PeerImport as unknown as { Peer?: typeof Peer; default?: typeof Peer }).Peer ??
        (PeerImport as unknown as { default?: typeof Peer }).default ??
        PeerImport);
import {
  P2PWorldEngine,
  deletePersistedWorld,
  findSavedWorldByInviteCode,
  listSavedP2PWorldSummaries,
  loadPersistedWorld,
  savePersistedWorld,
  buildInitialSharedWorldState,
} from './p2pWorldEngine';
import type {
  ChatMessageEntry,
  CityProgressPreset,
  PlayerWorldState,
  RemotePlayerPresence,
  SharedWorldState,
  TradeOfferPayload,
  UserAccount,
  WorldActionPayload,
  WorldDifficulty,
  WorldLobbySnapshot,
  WorldPreviewTheme,
  WorldRole,
  WorldSummary,
  WorldVehicleState,
} from './multiplayerTypes';

export type P2PPacketType =
  | 'join_request'
  | 'join_accept'
  | 'join_reject'
  | 'leave'
  | 'player_move'
  | 'player_moved'
  | 'vehicle_enter_req'
  | 'vehicle_enter_res'
  | 'vehicle_exit'
  | 'vehicle_move'
  | 'vehicle_moved'
  | 'world_action'
  | 'world_state'
  | 'player_sync'
  | 'presence'
  | 'chat_send'
  | 'chat_message'
  | 'trade_offer'
  | 'trade_respond'
  | 'trade_incoming'
  | 'lobby_req'
  | 'lobby_res'
  | 'lobby_updated'
  | 'toast'
  | 'suspicious_pulse'
  | 'teleport'
  | 'kicked'
  | 'world_deleted'
  | 'ping'
  | 'pong';

export interface P2PPacket {
  type: P2PPacketType;
  senderId: string;
  reqId?: string;
  payload?: unknown;
  ts: number;
}

const PEER_PREFIX = 'syndicat-i-';
const BC_NAME = 'syndicat_i_p2p_v2';
const MAX_PACKET_BYTES = 1_048_576;
const DEAD_PEER_MS = 15_000;
const HOST_TIMEOUT_MS = 15_000;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

type EventCallback = (...args: any[]) => void;

interface GuestSession {
  world: WorldSummary;
  inviteCode: string;
  hostPeerId: string;
  sharedState: SharedWorldState;
  myPlayerState: PlayerWorldState;
  members: WorldLobbySnapshot['members'];
  chatHistory: ChatMessageEntry[];
  connectedVia: 'webrtc' | 'broadcast' | 'none';
}

export class P2PManager {
  private user: UserAccount | null = null;
  private peer: Peer | null = null;
  private peerOpenCode: string | null = null;
  private bc: BroadcastChannel | null = null;
  private isHost = false;
  private hostConnections = new Map<string, DataConnection>(); // userId -> DataConnection
  private peerIdToUserId = new Map<string, string>(); // peerId -> userId
  private peerLastSeen = new Map<string, number>(); // userId -> timestamp
  private guestHostConn: DataConnection | null = null;
  private guestSession: GuestSession | null = null;
  private discoveredPublicWorlds = new Map<string, { world: WorldSummary; lastSeen: number }>();
  private listeners = new Map<string, Set<EventCallback>>();
  private pendingRequests = new Map<string, { resolve: (v: any) => void; reject: (e: Error) => void; timer: number }>();
  private heartbeatTimer: number | null = null;
  private announceTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private intentionalDisconnect = false;
  private lastJoinCode: string | null = null;
  private guestLastHostSeen = 0;
  private guestJoinAccepted = false;
  private beforeUnloadBound = () => this.handleBeforeUnload();

  public readonly engine: P2PWorldEngine;

  constructor() {
    this.engine = new P2PWorldEngine({
      emitWorldSnapshot: (worldId, shared) => {
        this.emit('world:state', { worldId, sharedState: shared });
        this.broadcastFromHost('world_state', { worldId, sharedState: shared });
      },
      emitPlayerSync: (worldId, userId, player) => {
        if (this.user && userId === this.user.id) {
          this.emit('world:player_sync', { worldId, playerState: player });
        } else {
          this.sendToGuest(userId, 'player_sync', { worldId, playerState: player });
        }
      },
      emitPresenceUpdated: (worldId, players) => {
        this.emit('world:presence', { worldId, players });
        this.broadcastFromHost('presence', { worldId, players });
      },
      emitLobbyUpdated: (worldId) => {
        this.emit('world:lobby_updated', { worldId });
        this.broadcastFromHost('lobby_updated', { worldId });
      },
      emitToastToUser: (worldId, userId, text, tone) => {
        if (this.user && userId === this.user.id) {
          this.emit('world:toast', { worldId, text, tone });
        } else {
          this.sendToGuest(userId, 'toast', { worldId, text, tone });
        }
      },
      emitToastToRoom: (worldId, text, tone) => {
        this.emit('world:toast', { worldId, text, tone });
        this.broadcastFromHost('toast', { worldId, text, tone });
      },
      emitSuspiciousPulse: (worldId, userId, severity, label) => {
        if (this.user && userId === this.user.id) {
          this.emit('world:suspicious_pulse', { worldId, severity, label });
        } else {
          this.sendToGuest(userId, 'suspicious_pulse', { worldId, severity, label });
        }
      },
      emitTeleportUser: (worldId, userId, x, z) => {
        if (this.user && userId === this.user.id) {
          this.emit('world:teleport', { worldId, x, z });
        } else {
          this.sendToGuest(userId, 'teleport', { worldId, x, z });
        }
      },
      emitChatMessage: (worldId, entry) => {
        this.emit('chat:message', entry);
        this.broadcastFromHost('chat_message', { worldId, entry });
      },
      emitTradeIncoming: (worldId, toUserId, trade) => {
        if (this.user && toUserId === this.user.id) {
          this.emit('trade:incoming', trade);
        } else {
          this.sendToGuest(toUserId, 'trade_incoming', { worldId, trade });
        }
      },
      emitKicked: (worldId, userId) => {
        this.sendToGuest(userId, 'kicked', { worldId });
        const conn = this.hostConnections.get(userId);
        if (conn) {
          this.peerIdToUserId.delete(conn.peer);
          window.setTimeout(() => {
            try {
              conn.close();
            } catch {
              // Ignore
            }
          }, 150);
          this.hostConnections.delete(userId);
        }
        this.peerLastSeen.delete(userId);
      },
      emitWorldDeleted: (worldId) => {
        this.emit('world:deleted', { worldId });
        this.broadcastFromHost('world_deleted', { worldId });
      },
    });

    this.initBroadcastChannel();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.beforeUnloadBound);
    }
  }

  private handleBeforeUnload(): void {
    if (this.isHost && this.engine.active) {
      this.engine.flushSave();
    } else if (!this.isHost && this.guestSession && this.user) {
      try {
        this.sendToHost('leave');
      } catch {
        // Ignore best-effort unload send
      }
    }
  }

  public setUser(user: UserAccount | null): void {
    this.user = user;
  }

  public getUser(): UserAccount | null {
    return this.user;
  }

  public isHosting(): boolean {
    return this.isHost && this.engine.active !== null;
  }

  public getActiveWorldId(): string | null {
    if (this.isHost && this.engine.active) return this.engine.active.world.id;
    return this.guestSession?.world.id ?? null;
  }

  public on(event: string, cb: EventCallback): void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(cb);
  }

  public off(event: string, cb: EventCallback): void {
    this.listeners.get(event)?.delete(cb);
  }

  public emit(event: string, ...args: any[]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((cb) => {
      try {
        cb(...args);
      } catch (err) {
        console.warn(`P2P listener error (${event}):`, err);
      }
    });
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(BC_NAME);
      this.bc.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as {
          kind?: string;
          code?: string;
          targetId?: string;
          skipUserIds?: string[];
          packet?: P2PPacket;
          world?: WorldSummary;
        };
        if (!msg || typeof msg !== 'object') return;
        if (msg.kind === 'announce' && msg.world && msg.world.visibility === 'public') {
          if (msg.world.id !== this.engine.active?.world.id) {
            this.discoveredPublicWorlds.set(msg.world.id, { world: msg.world, lastSeen: Date.now() });
          }
          return;
        }
        if (msg.kind === 'signal' && msg.packet) {
          // Host receives BroadcastChannel packets targeting its invite code
          if (this.isHost && this.engine.active && msg.code === this.engine.active.world.inviteCode) {
            if (msg.packet.senderId === this.user?.id) return;
            this.handleHostPacket(msg.packet, null, true);
            return;
          }
          // Guest receives BroadcastChannel packets targeted to its userId or broadcast ('*')
          if (
            !this.isHost &&
            this.guestSession &&
            msg.code === this.guestSession.inviteCode &&
            (msg.targetId === '*' || msg.targetId === this.user?.id)
          ) {
            if (msg.packet.senderId === this.user?.id) return;
            // Prevent duplicate packets when already connected over WebRTC DataChannel
            if (this.user && Array.isArray(msg.skipUserIds) && msg.skipUserIds.includes(this.user.id)) {
              return;
            }
            if (
              this.guestHostConn?.open &&
              this.guestSession.connectedVia === 'webrtc' &&
              msg.packet.type !== 'join_accept' &&
              msg.packet.type !== 'join_reject'
            ) {
              return;
            }
            this.handleGuestPacket(msg.packet);
          }
        }
      };
    } catch {
      this.bc = null;
    }
  }

  public getPublicWorlds(): WorldSummary[] {
    const now = Date.now();
    for (const [id, entry] of this.discoveredPublicWorlds.entries()) {
      if (now - entry.lastSeen > 15_000) this.discoveredPublicWorlds.delete(id);
    }
    const localPublic = listSavedP2PWorldSummaries().filter((w) => w.visibility === 'public');
    const byId = new Map<string, WorldSummary>();
    for (const w of localPublic) byId.set(w.id, w);
    for (const entry of this.discoveredPublicWorlds.values()) {
      byId.set(entry.world.id, { ...entry.world, isOnline: true });
    }
    return Array.from(byId.values());
  }

  private createPeer(requestedId?: string): Promise<Peer> {
    if (this.peer && !this.peer.destroyed) {
      if (!requestedId || this.peer.id === requestedId) {
        if (this.peer.open) return Promise.resolve(this.peer);
      }
      this.peer.destroy();
      this.peer = null;
    }

    return new Promise((resolve, reject) => {
      const peer = requestedId
        ? new PeerCtor(requestedId, { config: { iceServers: ICE_SERVERS } })
        : new PeerCtor({ config: { iceServers: ICE_SERVERS } });

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            peer.destroy();
          } catch {
            // Ignore destroy failure
          }
          reject(new Error('Signalisierungs-Server nicht erreichbar (Timeout).'));
        }
      }, 9000);

      peer.on('open', () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          this.peer = peer;
          resolve(peer);
        }
      });

      peer.on('error', (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error(msg));
        } else {
          console.warn('PeerJS error:', msg);
          if (!this.isHost && this.guestSession && !this.intentionalDisconnect) {
            this.scheduleReconnect();
          }
        }
      });

      peer.on('disconnected', () => {
        if (!this.intentionalDisconnect && peer && !peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // Ignore reconnect failure
          }
        }
      });
    });
  }

  private sendPacketRaw(conn: DataConnection | null, bcCode: string | null, bcTarget: string, packet: P2PPacket): void {
    const serialized = JSON.stringify(packet);
    if (serialized.length > MAX_PACKET_BYTES) {
      console.warn(`P2P packet dropped (${packet.type}): ${serialized.length} bytes exceeds limit.`);
      return;
    }
    if (conn && conn.open) {
      try {
        conn.send(serialized);
        return;
      } catch {
        // Fallback to BroadcastChannel below
      }
    }
    if (this.bc && bcCode) {
      try {
        this.bc.postMessage({ kind: 'signal', code: bcCode, targetId: bcTarget, packet });
      } catch {
        // Ignore
      }
    }
  }

  private sendToGuest(userId: string, type: P2PPacketType, payload?: unknown, reqId?: string): void {
    if (!this.isHost || !this.engine.active || !this.user) return;
    const packet: P2PPacket = { type, senderId: this.user.id, reqId, payload, ts: Date.now() };
    const conn = this.hostConnections.get(userId) ?? null;
    this.sendPacketRaw(conn, this.engine.active.world.inviteCode, userId, packet);
  }

  private broadcastFromHost(type: P2PPacketType, payload?: unknown, excludeUserId?: string): void {
    if (!this.isHost || !this.engine.active || !this.user) return;
    const packet: P2PPacket = { type, senderId: this.user.id, payload, ts: Date.now() };
    const serialized = JSON.stringify(packet);
    if (serialized.length > MAX_PACKET_BYTES) {
      console.warn(`P2P broadcast dropped (${type}): ${serialized.length} bytes exceeds limit.`);
      return;
    }

    const skipUserIds: string[] = [];
    for (const [uid, conn] of this.hostConnections.entries()) {
      if (uid === excludeUserId) {
        skipUserIds.push(uid);
        continue;
      }
      if (conn.open) {
        try {
          conn.send(serialized);
          skipUserIds.push(uid);
        } catch {
          // Ignore broken pipe; heartbeat removes it
        }
      }
    }
    if (excludeUserId && !skipUserIds.includes(excludeUserId)) {
      skipUserIds.push(excludeUserId);
    }

    // Broadcast on BroadcastChannel only for same-browser guests without an active WebRTC pipe
    if (this.bc) {
      try {
        this.bc.postMessage({
          kind: 'signal',
          code: this.engine.active.world.inviteCode,
          targetId: '*',
          skipUserIds,
          packet,
        });
      } catch {
        // Ignore
      }
    }
  }

  private sendToHost(type: P2PPacketType, payload?: unknown, reqId?: string): void {
    if (this.isHost || !this.guestSession || !this.user) return;
    const packet: P2PPacket = { type, senderId: this.user.id, reqId, payload, ts: Date.now() };
    this.sendPacketRaw(this.guestHostConn, this.guestSession.inviteCode, 'host', packet);
  }

  private requestFromHost<T>(type: P2PPacketType, payload: unknown, timeoutMs = 8000): Promise<T> {
    const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pendingRequests.delete(reqId);
        reject(new Error('Zeitüberschreitung bei der Verbindung zum Host.'));
      }, timeoutMs);
      this.pendingRequests.set(reqId, { resolve, reject, timer });
      this.sendToHost(type, payload, reqId);
    });
  }

  private parsePacket(raw: unknown): P2PPacket | null {
    try {
      const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!obj || typeof obj !== 'object' || typeof (obj as P2PPacket).type !== 'string') return null;
      return obj as P2PPacket;
    } catch {
      return null;
    }
  }

  // ==========================================
  // HOST LIFECYCLE
  // ==========================================

  public createWorld(opts: {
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
    if (!this.user) throw new Error('Bitte melde dich zuerst an.');
    const created = this.engine.createWorld(this.user, opts);
    return created.world;
  }

  public async hostWorld(worldId: string): Promise<WorldLobbySnapshot> {
    if (!this.user) throw new Error('Bitte melde dich zuerst an.');
    this.intentionalDisconnect = false;
    this.teardownConnections();

    const ok = this.engine.startHostRoom(worldId, this.user);
    if (!ok || !this.engine.active) throw new Error('Welt konnte nicht geladen werden.');

    this.isHost = true;
    this.guestSession = null;
    const code = this.engine.active.world.inviteCode;

    // Register host Peer ID on PeerJS cloud signaling (with graceful fallback to BroadcastChannel-only)
    try {
      const peer = await this.createPeer(`${PEER_PREFIX}${code}`);
      this.peerOpenCode = code;
      peer.on('connection', (conn) => this.attachHostConnection(conn));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('PeerJS cloud signaling unavailable; same-browser BroadcastChannel P2P remains active.', err);
      this.peerOpenCode = null;
      this.emit('world:toast', {
        worldId,
        text: msg.toLowerCase().includes('taken') || msg.toLowerCase().includes('unavailable')
          ? 'Hinweis: Einladungscode noch kurz vom Broker belegt — lokaler Tab-Modus aktiv.'
          : 'Internet-Signalisierung gerade nicht erreichbar — lokaler Tab-Modus aktiv.',
        tone: 'warn',
      });
    }

    this.startHostTimers();

    const snap = this.getHostLobbySnapshot()!;
    this.emit('world:joined', {
      world: snap.world,
      sharedState: snap.sharedState,
      myPlayerState: snap.myPlayerState,
      remotePlayers: this.engine.getRemotePresenceList(),
      chatHistory: this.engine.active.chatHistory,
    });
    return snap;
  }

  private attachHostConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const packet = this.parsePacket(raw);
      if (!packet) return;
      this.handleHostPacket(packet, conn, false);
    });
    conn.on('error', (err) => {
      console.warn('P2P guest DataConnection error:', err);
    });
    conn.on('close', () => {
      const uid = this.peerIdToUserId.get(conn.peer);
      if (uid) {
        this.peerIdToUserId.delete(conn.peer);
        if (this.hostConnections.get(uid) === conn) {
          this.hostConnections.delete(uid);
          this.peerLastSeen.delete(uid);
          this.engine.leavePlayer(uid);
        }
      }
    });
  }

  private handleHostPacket(packet: P2PPacket, conn: DataConnection | null, fromBc: boolean): void {
    if (!this.engine.active || !this.user) return;

    // Bind & enforce authenticated userId per WebRTC connection (prevents senderId spoofing)
    let senderId = packet.senderId;
    if (!senderId) return;

    if (packet.type === 'join_request') {
      const p = packet.payload as { user?: UserAccount; isReconnect?: boolean };
      if (!p?.user?.id) return;
      const joiningUser = p.user;
      if (joiningUser.id === this.user.id) {
        this.sendPacketRaw(conn, this.engine.active.world.inviteCode, joiningUser.id, {
          type: 'join_reject',
          senderId: this.user.id,
          reqId: packet.reqId,
          payload: { error: 'Dieser Account ist in dieser Welt bereits als Host aktiv.' },
          ts: Date.now(),
        });
        return;
      }
      // Close any stale duplicate connection for the same userId
      const existingConn = this.hostConnections.get(joiningUser.id);
      if (existingConn && conn && existingConn !== conn) {
        this.peerIdToUserId.delete(existingConn.peer);
        try {
          existingConn.close();
        } catch {
          // Ignore
        }
      }
      if (conn) {
        this.hostConnections.set(joiningUser.id, conn);
        this.peerIdToUserId.set(conn.peer, joiningUser.id);
      }
      this.peerLastSeen.set(joiningUser.id, Date.now());
      const res = this.engine.joinPlayer(joiningUser, Boolean(p.isReconnect));
      if (!res.ok) {
        this.sendPacketRaw(conn, this.engine.active.world.inviteCode, joiningUser.id, {
          type: 'join_reject',
          senderId: this.user.id,
          reqId: packet.reqId,
          payload: { error: res.error },
          ts: Date.now(),
        });
        return;
      }
      const acceptPayload = {
        world: res.world,
        sharedState: this.engine.active.shared,
        myPlayerState: res.player,
        members: Array.from(this.engine.active.members.values()),
        remotePlayers: this.engine.getRemotePresenceList(),
        chatHistory: this.engine.active.chatHistory,
        via: fromBc ? 'broadcast' : 'webrtc',
      };
      this.sendPacketRaw(conn, this.engine.active.world.inviteCode, joiningUser.id, {
        type: 'join_accept',
        senderId: this.user.id,
        reqId: packet.reqId,
        payload: acceptPayload,
        ts: Date.now(),
      });
      return;
    }

    // All non-join packets must come from a joined peer (and WebRTC peer must match bound userId)
    if (conn) {
      const boundUid = this.peerIdToUserId.get(conn.peer);
      if (!boundUid) return;
      senderId = boundUid;
    } else {
      if (senderId === this.user.id || !this.engine.active.onlineUserIds.has(senderId)) return;
    }

    this.peerLastSeen.set(senderId, Date.now());

    switch (packet.type) {
      case 'leave': {
        const activeConn = this.hostConnections.get(senderId);
        if (conn && activeConn && activeConn !== conn) return;
        if (activeConn) {
          this.peerIdToUserId.delete(activeConn.peer);
          try {
            activeConn.close();
          } catch {
            // Ignore
          }
          this.hostConnections.delete(senderId);
        }
        this.peerLastSeen.delete(senderId);
        this.engine.leavePlayer(senderId);
        break;
      }

      case 'player_move': {
        const mv = packet.payload as {
          x: number;
          y: number;
          z: number;
          yaw: number;
          stamina: number;
          moving: boolean;
        };
        if (
          !mv ||
          !Number.isFinite(mv.x) ||
          !Number.isFinite(mv.y) ||
          !Number.isFinite(mv.z) ||
          !Number.isFinite(mv.yaw) ||
          !Number.isFinite(mv.stamina)
        ) {
          return;
        }
        const rp = this.engine.updatePlayerTransform(senderId, {
          x: mv.x,
          y: mv.y,
          z: mv.z,
          yaw: mv.yaw,
          stamina: mv.stamina,
          moving: Boolean(mv.moving),
        });
        if (rp) {
          this.emit('player:moved', rp);
          this.broadcastFromHost('player_moved', rp, senderId);
        }
        break;
      }

      case 'vehicle_enter_req': {
        const vehicleId = String((packet.payload as { vehicleId?: string })?.vehicleId ?? '');
        const res = this.engine.enterVehicle(senderId, vehicleId);
        this.sendToGuest(senderId, 'vehicle_enter_res', res, packet.reqId);
        break;
      }

      case 'vehicle_exit': {
        const pos = packet.payload as { x?: number; z?: number };
        const safeX = typeof pos?.x === 'number' && Number.isFinite(pos.x) ? pos.x : undefined;
        const safeZ = typeof pos?.z === 'number' && Number.isFinite(pos.z) ? pos.z : undefined;
        this.engine.exitVehicle(senderId, safeX, safeZ);
        break;
      }

      case 'vehicle_move': {
        const vm = packet.payload as { vehicleId: string; x: number; z: number; yaw: number };
        if (
          !vm ||
          typeof vm.vehicleId !== 'string' ||
          !Number.isFinite(vm.x) ||
          !Number.isFinite(vm.z) ||
          !Number.isFinite(vm.yaw)
        ) {
          return;
        }
        const ok = this.engine.updateVehicleTransform(senderId, vm.vehicleId, vm.x, vm.z, vm.yaw);
        if (ok) {
          const out = { vehicleId: vm.vehicleId, x: vm.x, z: vm.z, yaw: vm.yaw, driverUserId: senderId };
          this.emit('vehicle:moved', out);
          this.broadcastFromHost('vehicle_moved', out, senderId);
        }
        break;
      }

      case 'world_action': {
        this.engine.executeAction(senderId, packet.payload as WorldActionPayload);
        break;
      }

      case 'chat_send': {
        const msg = String((packet.payload as { message?: string })?.message ?? '');
        this.engine.postPlayerChat(senderId, msg);
        break;
      }

      case 'trade_offer': {
        try {
          this.engine.proposeTrade(senderId, packet.payload as any);
        } catch (err) {
          this.sendToGuest(senderId, 'toast', {
            worldId: this.engine.active.world.id,
            text: err instanceof Error ? err.message : 'Handel fehlgeschlagen.',
            tone: 'warn',
          });
        }
        break;
      }

      case 'trade_respond': {
        const tr = packet.payload as { tradeId: string; accept: boolean };
        this.engine.respondTrade(tr.tradeId, senderId, Boolean(tr.accept));
        break;
      }

      case 'lobby_req': {
        const snap = this.getHostLobbySnapshot(senderId);
        if (snap) this.sendToGuest(senderId, 'lobby_res', snap, packet.reqId);
        break;
      }

      case 'ping': {
        this.sendToGuest(senderId, 'pong', { t: Date.now() });
        break;
      }
    }
  }

  private startHostTimers(): void {
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    if (this.announceTimer !== null) window.clearInterval(this.announceTimer);

    // Immediate announce for instant same-browser public world discovery
    if (this.bc && this.engine.active?.world.visibility === 'public') {
      try {
        this.bc.postMessage({ kind: 'announce', world: { ...this.engine.active.world, isOnline: true } });
      } catch {
        // Ignore
      }
    }

    // Prune frozen/disconnected peers (timeout after DEAD_PEER_MS without traffic)
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.isHost || !this.engine.active) return;
      const now = Date.now();
      for (const uid of Array.from(this.engine.active.onlineUserIds)) {
        if (uid === this.user?.id) continue;
        const seen = this.peerLastSeen.get(uid) ?? now;
        if (now - seen > DEAD_PEER_MS) {
          const conn = this.hostConnections.get(uid);
          if (conn) {
            this.peerIdToUserId.delete(conn.peer);
            try {
              conn.close();
            } catch {
              // Ignore
            }
          }
          this.hostConnections.delete(uid);
          this.peerLastSeen.delete(uid);
          this.engine.leavePlayer(uid);
        }
      }
      this.broadcastFromHost('ping', { t: now });
    }, 3500);

    // Announce public worlds on BroadcastChannel every 2.5s for instant same-browser discovery
    this.announceTimer = window.setInterval(() => {
      if (!this.isHost || !this.engine.active || !this.bc) return;
      if (this.engine.active.world.visibility === 'public') {
        try {
          this.bc.postMessage({ kind: 'announce', world: { ...this.engine.active.world, isOnline: true } });
        } catch {
          // Ignore
        }
      }
    }, 2500);
  }

  public getHostLobbySnapshot(forUserId?: string): WorldLobbySnapshot | null {
    if (!this.engine.active) return null;
    const uid = forUserId ?? this.user?.id ?? '';
    const player =
      this.engine.active.players.get(uid) ??
      Array.from(this.engine.active.players.values())[0];
    const role = this.engine.active.members.get(uid)?.role ?? 'mitglied';
    return {
      world: { ...this.engine.active.world, myRole: role, isOnline: true },
      members: Array.from(this.engine.active.members.values()),
      pendingInvites: [],
      sharedState: this.engine.active.shared,
      myPlayerState: player,
    };
  }

  // ==========================================
  // GUEST JOIN & AUTO-RECONNECT
  // ==========================================

  public async joinWorldByCode(code: string, isReconnect = false): Promise<WorldSummary> {
    if (!this.user) throw new Error('Bitte melde dich zuerst an.');
    const cleanCode = code.trim().toUpperCase().replace(/^SYNDICAT-I-/i, '');
    if (!cleanCode || cleanCode.length < 4) {
      throw new Error('Bitte einen gültigen 6-stelligen Einladungscode eingeben.');
    }

    // If this browser owns the saved world with that invite code, host it directly!
    const localSaved = findSavedWorldByInviteCode(cleanCode);
    if (localSaved && localSaved.world.ownerId === this.user.id) {
      const snap = await this.hostWorld(localSaved.world.id);
      return snap.world;
    }

    // Clean up any previous connections cleanly without losing reconnect counter
    const savedAttempt = isReconnect ? this.reconnectAttempt : 0;
    this.teardownConnections();
    this.reconnectAttempt = savedAttempt;
    this.intentionalDisconnect = false;
    this.isHost = false;
    this.lastJoinCode = cleanCode;
    this.guestJoinAccepted = false;
    this.guestLastHostSeen = Date.now();
    this.engine.stopHostRoom();

    // Prepare guest session shell so BroadcastChannel replies are captured immediately
    this.guestSession = {
      world: {
        id: '',
        name: 'Verbinde...',
        description: '',
        ownerId: '',
        ownerName: '',
        visibility: 'private',
        maxPlayers: 8,
        onlineCount: 1,
        memberCount: 1,
        difficulty: 'normal',
        startingCash: 280,
        cityProgress: 'neu',
        cheatsEnabled: false,
        previewTheme: 'downtown_sunset',
        inviteCode: cleanCode,
        createdAt: Date.now(),
        lastPlayedAt: Date.now(),
        myRole: 'mitglied',
        isOnline: false,
      },
      inviteCode: cleanCode,
      hostPeerId: `${PEER_PREFIX}${cleanCode}`,
      sharedState: {} as SharedWorldState,
      myPlayerState: {} as PlayerWorldState,
      members: [],
      chatHistory: [],
      connectedVia: 'none',
    };

    const reqId = `join_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const reqPromise = new Promise<any>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pendingRequests.delete(reqId);
        reject(new Error('Zeitüberschreitung bei der Verbindung zum Host.'));
      }, 9500);
      this.pendingRequests.set(reqId, { resolve, reject, timer });
    });

    // Probe same-browser host immediately over BroadcastChannel using the exact same reqId
    if (this.bc) {
      this.bc.postMessage({
        kind: 'signal',
        code: cleanCode,
        targetId: 'host',
        packet: {
          type: 'join_request',
          senderId: this.user.id,
          reqId,
          payload: { user: this.user, isReconnect },
          ts: Date.now(),
        } as P2PPacket,
      });
    }

    const joinViaWebRTC = async (): Promise<void> => {
      const peer = await this.createPeer();
      const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, { reliable: true });
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          try {
            conn.close();
          } catch {
            // Ignore
          }
          reject(new Error('WebRTC Timeout'));
        }, 7000);
        conn.on('open', () => {
          window.clearTimeout(timeout);
          this.guestHostConn = conn;
          conn.on('data', (raw) => {
            const packet = this.parsePacket(raw);
            if (packet) this.handleGuestPacket(packet);
          });
          conn.on('close', () => {
            if (this.guestHostConn === conn) {
              this.guestHostConn = null;
            }
            if (!this.intentionalDisconnect && this.guestSession && this.guestJoinAccepted) {
              this.emit('world:toast', {
                worldId: this.guestSession.world.id,
                text: 'Verbindung zum Host unterbrochen — versuche Wiederverbindung...',
                tone: 'warn',
              });
              this.scheduleReconnect();
            }
          });
          conn.on('error', (err) => {
            console.warn('P2P host DataConnection error:', err);
          });
          resolve();
        });
        conn.on('error', (err) => {
          window.clearTimeout(timeout);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
      });
    };

    // Connect over WebRTC (cross-device/internet) and re-send the EXACT same reqId if still pending
    joinViaWebRTC()
      .then(() => {
        if (this.guestSession && this.pendingRequests.has(reqId)) {
          this.sendToHost('join_request', { user: this.user, isReconnect }, reqId);
        } else if (this.guestSession && this.guestJoinAccepted && this.guestSession.connectedVia === 'broadcast') {
          // Upgrade existing same-browser BroadcastChannel session to direct WebRTC pipe
          this.guestSession.connectedVia = 'webrtc';
          this.sendToHost('join_request', { user: this.user, isReconnect: true });
        }
      })
      .catch(() => {
        // BroadcastChannel may still succeed for same-browser tabs
      });

    try {
      const accept = await reqPromise;
      this.reconnectAttempt = 0;
      this.guestJoinAccepted = true;
      this.guestLastHostSeen = Date.now();
      this.guestSession = {
        world: accept.world,
        inviteCode: cleanCode,
        hostPeerId: `${PEER_PREFIX}${cleanCode}`,
        sharedState: accept.sharedState,
        myPlayerState: accept.myPlayerState,
        members: accept.members ?? [],
        chatHistory: accept.chatHistory ?? [],
        connectedVia: accept.via === 'broadcast' ? 'broadcast' : 'webrtc',
      };
      this.startGuestHeartbeat();
      this.emit('world:joined', {
        world: accept.world,
        sharedState: accept.sharedState,
        myPlayerState: accept.myPlayerState,
        remotePlayers: accept.remotePlayers ?? [],
        chatHistory: accept.chatHistory ?? [],
      });
      return accept.world;
    } catch (err) {
      if (!isReconnect) {
        this.teardownConnections();
      }
      throw new Error(
        err instanceof Error
          ? `${err.message} (Prüfe, ob der Host die Welt geöffnet hat und der Code „${cleanCode}“ stimmt.)`
          : `Keine aktive Welt mit Code „${cleanCode}“ gefunden.`
      );
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.intentionalDisconnect || !this.lastJoinCode) return;
    if (this.reconnectAttempt >= 4) {
      this.emit('world:toast', {
        worldId: this.guestSession?.world.id ?? '',
        text: 'Host nicht erreichbar — Verbindung wurde getrennt.',
        tone: 'warn',
      });
      const wid = this.guestSession?.world.id ?? '';
      this.intentionalDisconnect = true;
      this.teardownConnections();
      this.emit('world:deleted', { worldId: wid, reason: 'host_unreachable' });
      return;
    }
    const delay = Math.min(8000, 1500 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalDisconnect || !this.lastJoinCode) return;
      this.joinWorldByCode(this.lastJoinCode, true).catch(() => {
        this.scheduleReconnect();
      });
    }, delay);
  }

  private startGuestHeartbeat(): void {
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = window.setInterval(() => {
      if (this.isHost || !this.guestSession) return;
      if (Date.now() - this.guestLastHostSeen > HOST_TIMEOUT_MS) {
        this.emit('world:toast', {
          worldId: this.guestSession.world.id,
          text: 'Keine Antwort vom Host — versuche Wiederverbindung...',
          tone: 'warn',
        });
        this.scheduleReconnect();
        return;
      }
      this.sendToHost('ping', { t: Date.now() });
    }, 3500);
  }

  private handleGuestPacket(packet: P2PPacket): void {
    this.guestLastHostSeen = Date.now();

    // Resolve pending request-response calls
    if (packet.reqId && this.pendingRequests.has(packet.reqId)) {
      const pending = this.pendingRequests.get(packet.reqId)!;
      this.pendingRequests.delete(packet.reqId);
      window.clearTimeout(pending.timer);
      if (packet.type === 'join_reject') {
        pending.reject(new Error(String((packet.payload as { error?: string })?.error ?? 'Beitritt abgelehnt.')));
      } else {
        pending.resolve(packet.payload);
      }
      return;
    }

    const p = packet.payload as any;
    switch (packet.type) {
      case 'join_accept': {
        // Ignore duplicate join_accept once already joined for this session
        if (!this.guestSession || this.guestJoinAccepted) {
          if (this.guestSession && p?.via === 'webrtc') {
            this.guestSession.connectedVia = 'webrtc';
          }
          break;
        }
        this.guestJoinAccepted = true;
        this.guestSession.world = p.world;
        this.guestSession.sharedState = p.sharedState;
        this.guestSession.myPlayerState = p.myPlayerState;
        this.guestSession.members = p.members ?? [];
        this.guestSession.chatHistory = p.chatHistory ?? [];
        this.guestSession.connectedVia = p.via === 'broadcast' ? 'broadcast' : 'webrtc';
        this.startGuestHeartbeat();
        this.emit('world:joined', {
          world: p.world,
          sharedState: p.sharedState,
          myPlayerState: p.myPlayerState,
          remotePlayers: p.remotePlayers ?? [],
          chatHistory: p.chatHistory ?? [],
        });
        break;
      }
      case 'world_state':
        if (this.guestSession) this.guestSession.sharedState = p.sharedState;
        this.emit('world:state', p);
        break;
      case 'player_sync':
        if (this.guestSession) this.guestSession.myPlayerState = p.playerState;
        this.emit('world:player_sync', p);
        break;
      case 'presence':
        this.emit('world:presence', p);
        break;
      case 'player_moved':
        this.emit('player:moved', p);
        break;
      case 'vehicle_moved':
        this.emit('vehicle:moved', p);
        break;
      case 'chat_message':
        this.emit('chat:message', p.entry);
        break;
      case 'trade_incoming':
        this.emit('trade:incoming', p.trade);
        break;
      case 'lobby_updated':
        this.emit('world:lobby_updated', p);
        break;
      case 'toast':
        this.emit('world:toast', p);
        break;
      case 'suspicious_pulse':
        this.emit('world:suspicious_pulse', p);
        break;
      case 'teleport':
        this.emit('world:teleport', p);
        break;
      case 'kicked':
        this.intentionalDisconnect = true;
        this.teardownConnections();
        this.emit('world:kicked', p);
        break;
      case 'world_deleted':
        this.intentionalDisconnect = true;
        this.teardownConnections();
        this.emit('world:deleted', p);
        break;
      case 'ping':
        this.sendToHost('pong', { t: Date.now() });
        break;
    }
  }

  // ==========================================
  // UNIFIED GAMEPLAY ACTIONS (HOST OR GUEST)
  // ==========================================

  public sendTransform(x: number, y: number, z: number, yaw: number, moving: boolean, stamina: number): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      const rp = this.engine.updatePlayerTransform(this.user.id, { x, y, z, yaw, moving, stamina });
      if (rp) this.broadcastFromHost('player_moved', rp, this.user.id);
    } else if (this.guestSession) {
      this.sendToHost('player_move', { x, y, z, yaw, moving, stamina });
    }
  }

  public sendAction(action: WorldActionPayload): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      this.engine.executeAction(this.user.id, action);
    } else if (this.guestSession) {
      this.sendToHost('world_action', action);
    }
  }

  public async enterVehicle(vehicleId: string): Promise<{ ok: boolean; error?: string; vehicle?: WorldVehicleState }> {
    if (!this.user) return { ok: false, error: 'Nicht angemeldet.' };
    if (this.isHost && this.engine.active) {
      return this.engine.enterVehicle(this.user.id, vehicleId);
    }
    if (this.guestSession) {
      try {
        return await this.requestFromHost('vehicle_enter_req', { vehicleId });
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Verbindungsfehler.' };
      }
    }
    return { ok: false, error: 'Nicht in einer Welt aktiv.' };
  }

  public exitVehicle(x?: number, z?: number): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      this.engine.exitVehicle(this.user.id, x, z);
    } else if (this.guestSession) {
      this.sendToHost('vehicle_exit', { x, z });
    }
  }

  public sendVehicleMove(payload: { vehicleId: string; x: number; z: number; yaw: number }): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      const ok = this.engine.updateVehicleTransform(this.user.id, payload.vehicleId, payload.x, payload.z, payload.yaw);
      if (ok) {
        this.broadcastFromHost(
          'vehicle_moved',
          { ...payload, driverUserId: this.user.id },
          this.user.id
        );
      }
    } else if (this.guestSession) {
      this.sendToHost('vehicle_move', payload);
    }
  }

  public sendChat(message: string): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      this.engine.postPlayerChat(this.user.id, message);
    } else if (this.guestSession) {
      this.sendToHost('chat_send', { message });
    }
  }

  public sendTradeOffer(payload: {
    toUserId: string;
    offerItemId: string | null;
    offerQty: number;
    offerCash: number;
    requestItemId: string | null;
    requestQty: number;
    requestCash: number;
  }): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      try {
        this.engine.proposeTrade(this.user.id, payload);
      } catch (err) {
        this.emit('world:toast', {
          worldId: this.engine.active.world.id,
          text: err instanceof Error ? err.message : 'Handel fehlgeschlagen.',
          tone: 'warn',
        });
      }
    } else if (this.guestSession) {
      this.sendToHost('trade_offer', payload);
    }
  }

  public respondTradeOffer(tradeId: string, accept: boolean): void {
    if (!this.user) return;
    if (this.isHost && this.engine.active) {
      this.engine.respondTrade(tradeId, this.user.id, accept);
    } else if (this.guestSession) {
      this.sendToHost('trade_respond', { tradeId, accept });
    }
  }

  public async getWorldLobby(worldId: string): Promise<WorldLobbySnapshot> {
    if (this.isHost && this.engine.active && this.engine.active.world.id === worldId) {
      return this.getHostLobbySnapshot()!;
    }
    if (!this.isHost && this.guestSession && this.guestSession.world.id === worldId) {
      try {
        return await this.requestFromHost<WorldLobbySnapshot>('lobby_req', { worldId }, 4000);
      } catch {
        return {
          world: this.guestSession.world,
          members: this.guestSession.members,
          pendingInvites: [],
          sharedState: this.guestSession.sharedState,
          myPlayerState: this.guestSession.myPlayerState,
        };
      }
    }
    const persisted = loadPersistedWorld(worldId);
    if (!persisted) {
      throw new Error('Welt wurde nicht gefunden.');
    }
    const uid = this.user?.id ?? '';
    const myPlayer = persisted.players[uid] ?? Object.values(persisted.players)[0];
    const role = persisted.members.find((m) => m.userId === uid)?.role ?? 'besitzer';
    return {
      world: { ...persisted.world, myRole: role, isOnline: this.engine.active?.world.id === worldId },
      members: persisted.members,
      pendingInvites: [],
      sharedState: persisted.shared,
      myPlayerState: myPlayer,
    };
  }

  public setMemberRole(targetUserId: string, role: WorldRole): boolean {
    if (!this.isHost || !this.user) return false;
    return this.engine.setMemberRole(this.user.id, targetUserId, role);
  }

  public kickMember(targetUserId: string): boolean {
    if (!this.isHost || !this.user) return false;
    return this.engine.kickMember(this.user.id, targetUserId);
  }

  public updateWorldSettings(
    worldId: string,
    patch: {
      name?: string;
      description?: string;
      visibility?: 'public' | 'private';
      maxPlayers?: number;
      cheatsEnabled?: boolean;
    }
  ): WorldSummary | null {
    if (this.isHost && this.engine.active?.world.id === worldId && this.user) {
      return this.engine.updateWorldSettings(this.user.id, patch);
    }
    const persisted = loadPersistedWorld(worldId);
    if (!persisted || !this.user || persisted.world.ownerId !== this.user.id) return null;
    if (patch.name) persisted.world.name = patch.name.trim().slice(0, 42);
    if (typeof patch.description === 'string') persisted.world.description = patch.description.trim().slice(0, 180);
    if (patch.visibility) persisted.world.visibility = patch.visibility;
    if (typeof patch.maxPlayers === 'number') persisted.world.maxPlayers = Math.max(2, Math.min(16, patch.maxPlayers));
    if (typeof patch.cheatsEnabled === 'boolean') persisted.world.cheatsEnabled = patch.cheatsEnabled;
    persisted.world.lastPlayedAt = Date.now();
    savePersistedWorld(persisted);
    return persisted.world;
  }

  public deleteWorld(worldId: string): void {
    if (this.isHost && this.engine.active?.world.id === worldId) {
      this.broadcastFromHost('world_deleted', { worldId, reason: 'deleted' });
      this.engine.stopHostRoom();
      this.teardownConnections();
    }
    deletePersistedWorld(worldId);
  }

  public resetWorld(worldId: string): SharedWorldState | null {
    if (this.isHost && this.engine.active?.world.id === worldId && this.user) {
      return this.engine.resetWorld(this.user.id);
    }
    const persisted = loadPersistedWorld(worldId);
    if (!persisted || !this.user || persisted.world.ownerId !== this.user.id) return null;
    persisted.shared = buildInitialSharedWorldState(persisted.world.cityProgress);
    persisted.ownedVehicles = [];
    persisted.world.lastPlayedAt = Date.now();
    savePersistedWorld(persisted);
    return persisted.shared;
  }

  public reemitActiveSession(): boolean {
    if (this.isHost && this.engine.active) {
      const snap = this.getHostLobbySnapshot();
      if (!snap) return false;
      this.emit('world:joined', {
        world: snap.world,
        sharedState: snap.sharedState,
        myPlayerState: snap.myPlayerState,
        remotePlayers: this.engine.getRemotePresenceList(),
        chatHistory: this.engine.active.chatHistory,
      });
      return true;
    }
    if (this.guestSession && this.guestJoinAccepted) {
      this.emit('world:joined', {
        world: this.guestSession.world,
        sharedState: this.guestSession.sharedState,
        myPlayerState: this.guestSession.myPlayerState,
        remotePlayers: [],
        chatHistory: this.guestSession.chatHistory,
      });
      return true;
    }
    return false;
  }

  public leaveWorld(): void {
    this.intentionalDisconnect = true;
    this.reconnectAttempt = 0;
    this.lastJoinCode = null;
    if (this.isHost && this.engine.active) {
      this.engine.flushSave();
      this.broadcastFromHost('toast', {
        worldId: this.engine.active.world.id,
        text: 'Der Host hat die Welt geschlossen (Spielstand lokal gespeichert).',
        tone: 'warn',
      });
      this.broadcastFromHost('world_deleted', { worldId: this.engine.active.world.id, reason: 'host_left' });
      this.engine.stopHostRoom();
    } else if (this.guestSession) {
      this.sendToHost('leave');
    }
    this.teardownConnections();
  }

  public disconnect(): void {
    this.leaveWorld();
  }

  public isConnected(): boolean {
    if (this.isHost && this.engine.active) return true;
    return Boolean(this.guestSession && this.guestJoinAccepted);
  }

  public teardownConnections(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.announceTimer !== null) {
      window.clearInterval(this.announceTimer);
      this.announceTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const p of this.pendingRequests.values()) {
      window.clearTimeout(p.timer);
      p.reject(new Error('Verbindung geschlossen.'));
    }
    this.pendingRequests.clear();
    for (const conn of this.hostConnections.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.hostConnections.clear();
    this.peerIdToUserId.clear();
    this.peerLastSeen.clear();
    if (this.guestHostConn) {
      try {
        this.guestHostConn.close();
      } catch {
        // Ignore
      }
      this.guestHostConn = null;
    }
    if (this.peer && !this.peer.destroyed) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.peerOpenCode = null;
    this.guestSession = null;
    this.guestJoinAccepted = false;
    this.isHost = false;
  }

  public getStatusLabel(): string {
    if (this.isHost && this.engine.active) {
      return this.peerOpenCode ? 'WebRTC Host (Online)' : 'Host (Lokal/LAN)';
    }
    if (this.guestSession && this.guestJoinAccepted) {
      return this.guestSession.connectedVia === 'webrtc' ? 'WebRTC Verbunden' : 'Lokal-Tab Verbunden';
    }
    return 'Bereit';
  }
}

export const p2pManager = new P2PManager();
