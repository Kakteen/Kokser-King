import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  areFriends,
  authenticateUser,
  createSession,
  createUserAccount,
  createWorld,
  createWorldInvite,
  db,
  deleteSession,
  deleteSoloSaveSlot,
  deleteWorldById,
  ensureWorldMember,
  findUserByUsername,
  getMemberRole,
  getSoloSaveSlot,
  getUserById,
  getUserByToken,
  getWorldByInviteCode,
  getWorldSummary,
  insertWorldChat,
  listFriendRequestsForUser,
  listFriendsForUser,
  listIncomingWorldInvites,
  listPendingInvitesForWorld,
  listPublicWorlds,
  listSoloSaveSlots,
  listWorldChat,
  listWorldMembers,
  listWorldsForUser,
  loadOrCreatePlayerWorldState,
  loadSharedWorldState,
  removeWorldMember,
  renameSoloSaveSlot,
  resetWorldData,
  respondFriendRequest,
  respondWorldInvite,
  saveSoloSaveSlot,
  searchUsersByPrefix,
  sendFriendRequest,
  setWorldMemberRole,
  touchUserSeen,
  updateWorldSettings,
} from './server/db.ts';
import { WorldEngine, type WorldActionPayload } from './server/worldEngine.ts';
import type {
  ChatMessageEntry,
  CityProgressPreset,
  UserAccount,
  WorldDifficulty,
  WorldPreviewTheme,
  WorldRole,
} from './src/game/multiplayerTypes.ts';

interface AuthedRequest extends Request {
  user?: UserAccount;
  authToken?: string;
}

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '1mb' }));

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: true,
    credentials: true,
  },
});

// Track user online presence across sockets and active worlds
const userSockets = new Map<string, Set<string>>();
const userActiveWorld = new Map<string, { worldId: string; worldName: string }>();

function getOnlineUserMap(): Map<string, { worldId: string | null; worldName: string | null }> {
  const map = new Map<string, { worldId: string | null; worldName: string | null }>();
  for (const [uid, sockets] of userSockets.entries()) {
    if (sockets.size === 0) continue;
    const w = userActiveWorld.get(uid);
    map.set(uid, {
      worldId: w?.worldId ?? null,
      worldName: w?.worldName ?? null,
    });
  }
  return map;
}

const engine = new WorldEngine({
  emitWorldSnapshot: (worldId, shared) => {
    io.to(`world:${worldId}`).emit('world:state', { worldId, sharedState: shared });
  },
  emitPlayerSync: (worldId, userId, player) => {
    io.to(`user:${userId}`).emit('world:player_sync', { worldId, playerState: player });
  },
  emitPresenceUpdated: (worldId) => {
    io.to(`world:${worldId}`).emit('world:presence', {
      worldId,
      players: engine.getRemotePresenceList(worldId),
    });
  },
  emitToastToUser: (worldId, userId, text, tone) => {
    io.to(`user:${userId}`).emit('world:toast', { worldId, text, tone });
  },
  emitToastToRoom: (worldId, text, tone) => {
    io.to(`world:${worldId}`).emit('world:toast', { worldId, text, tone });
  },
  emitSuspiciousPulse: (worldId, userId, severity, label) => {
    io.to(`user:${userId}`).emit('world:suspicious_pulse', { worldId, severity, label });
  },
  emitTeleportUser: (worldId, userId, x, z) => {
    io.to(`user:${userId}`).emit('world:teleport', { worldId, x, z });
  },
  emitChatMessage: (worldId, entry) => {
    io.to(`world:${worldId}`).emit('chat:message', entry);
  },
});
engine.start();

function notifyFriendsUpdated(userId: string): void {
  const friends = listFriendsForUser(userId, getOnlineUserMap());
  io.to(`user:${userId}`).emit('friends:refresh');
  for (const f of friends) {
    io.to(`user:${f.user.id}`).emit('friends:refresh');
  }
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Nicht angemeldet oder Sitzung abgelaufen.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  touchUserSeen(user.id);
  next();
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const user = getUserByToken(token);
    if (user) {
      req.user = user;
      req.authToken = token;
      touchUserSeen(user.id);
    }
  }
  next();
}

// ==========================================
// AUTH ROUTES
// ==========================================

app.post('/api/auth/register', (req: Request, res: Response) => {
  try {
    const username = String(req.body?.username ?? '').trim();
    const displayName = String(req.body?.displayName ?? username).trim();
    const password = String(req.body?.password ?? '');

    if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
      res.status(400).json({
        error: 'Benutzername muss 3–20 Zeichen lang sein (Buchstaben, Zahlen, _ . -).',
      });
      return;
    }
    if (password.length < 4 || password.length > 64) {
      res.status(400).json({ error: 'Passwort muss zwischen 4 und 64 Zeichen lang sein.' });
      return;
    }
    if (findUserByUsername(username)) {
      res.status(409).json({ error: 'Dieser Benutzername ist bereits vergeben.' });
      return;
    }

    const user = createUserAccount(username, displayName, password);
    const token = createSession(user.id);
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registrierung fehlgeschlagen.' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Bitte Benutzername und Passwort eingeben.' });
      return;
    }
    const user = authenticateUser(username, password);
    if (!user) {
      res.status(401).json({ error: 'Benutzername oder Passwort ungültig.' });
      return;
    }
    const token = createSession(user.id);
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.authToken) deleteSession(req.authToken);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});

// ==========================================
// SOLO SAVE SLOTS ROUTES
// ==========================================

app.get('/api/save-slots', optionalAuth, (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.id || 'local';
    const slots = listSoloSaveSlots(userId);
    res.json({ slots });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Speicherstände konnten nicht geladen werden.' });
  }
});

app.get('/api/save-slots/:slotIndex', optionalAuth, (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.id || 'local';
    const slotIndex = Number(req.params.slotIndex);
    const data = getSoloSaveSlot(slotIndex, userId);
    if (!data) {
      res.status(404).json({ error: 'Speicherplatz ist leer oder existiert nicht.' });
      return;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Laden fehlgeschlagen.' });
  }
});

app.post('/api/save-slots/:slotIndex', optionalAuth, (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.id || 'local';
    const slotIndex = Number(req.params.slotIndex);
    const state = req.body?.state;
    if (!state || typeof state !== 'object') {
      res.status(400).json({ error: 'Ungültiger Spielstand.' });
      return;
    }
    const name = String(req.body?.name ?? `Speicherplatz ${slotIndex}`);
    const playTimeSec = Number(req.body?.playTimeSec ?? 0);
    const meta = saveSoloSaveSlot(slotIndex, name, state, playTimeSec, userId);
    res.json({ ok: true, slot: meta });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.' });
  }
});

app.patch('/api/save-slots/:slotIndex/rename', optionalAuth, (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.id || 'local';
    const slotIndex = Number(req.params.slotIndex);
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Name darf nicht leer sein.' });
      return;
    }
    const ok = renameSoloSaveSlot(slotIndex, name, userId);
    res.json({ ok });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Umbenennen fehlgeschlagen.' });
  }
});

app.delete('/api/save-slots/:slotIndex', optionalAuth, (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.id || 'local';
    const slotIndex = Number(req.params.slotIndex);
    const ok = deleteSoloSaveSlot(slotIndex, userId);
    res.json({ ok });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Löschen fehlgeschlagen.' });
  }
});

// ==========================================
// FRIENDS & INVITES ROUTES
// ==========================================

app.get('/api/users/search', requireAuth, (req: AuthedRequest, res: Response) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) {
    res.json({ users: [] });
    return;
  }
  const onlineMap = getOnlineUserMap();
  const users = searchUsersByPrefix(q, req.user!.id).map((u) => ({
    ...u,
    online: onlineMap.has(u.id),
  }));
  res.json({ users });
});

app.get('/api/friends', requireAuth, (req: AuthedRequest, res: Response) => {
  const friends = listFriendsForUser(req.user!.id, getOnlineUserMap());
  const requests = listFriendRequestsForUser(req.user!.id);
  res.json({ friends, incoming: requests.incoming, outgoing: requests.outgoing });
});

app.post('/api/friends/request', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const username = String(req.body?.username ?? '').trim();
    const entry = sendFriendRequest(req.user!.id, username);
    io.to(`user:${entry.toUser.id}`).emit('friend:request', entry);
    res.status(201).json({ request: entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Anfrage fehlgeschlagen.' });
  }
});

app.post('/api/friends/respond', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const requestId = String(req.body?.requestId ?? '');
    const accept = Boolean(req.body?.accept);
    const result = respondFriendRequest(requestId, req.user!.id, accept);
    io.to(`user:${result.request.fromUser.id}`).emit('friends:refresh');
    io.to(`user:${req.user!.id}`).emit('friends:refresh');
    if (result.accepted) {
      io.to(`user:${result.request.fromUser.id}`).emit('world:toast', {
        worldId: '',
        text: `${req.user!.displayName} hat deine Freundschaftsanfrage angenommen!`,
        tone: 'success',
      });
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Fehler bei Anfrage.' });
  }
});

app.get('/api/invites', requireAuth, (req: AuthedRequest, res: Response) => {
  const invites = listIncomingWorldInvites(req.user!.id);
  res.json({ invites });
});

app.post('/api/invites/respond', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const inviteId = String(req.body?.inviteId ?? '');
    const accept = Boolean(req.body?.accept);
    const result = respondWorldInvite(inviteId, req.user!.id, accept);
    if (result.accepted) {
      io.to(`world:${result.worldId}`).emit('world:lobby_updated', { worldId: result.worldId });
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Fehler bei Einladung.' });
  }
});

// ==========================================
// WORLDS MANAGEMENT ROUTES
// ==========================================

app.get('/api/worlds/mine', requireAuth, (req: AuthedRequest, res: Response) => {
  const worlds = listWorldsForUser(req.user!.id, (wid) => engine.getOnlineCount(wid));
  res.json({ worlds });
});

app.get('/api/worlds/public', requireAuth, (req: AuthedRequest, res: Response) => {
  const worlds = listPublicWorlds(req.user!.id, (wid) => engine.getOnlineCount(wid));
  res.json({ worlds });
});

app.post('/api/worlds', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    if (name.length < 2 || name.length > 42) {
      res.status(400).json({ error: 'Weltname muss zwischen 2 und 42 Zeichen lang sein.' });
      return;
    }

    const visibility = req.body?.visibility === 'public' ? 'public' : 'private';
    const maxPlayers = Number(req.body?.maxPlayers ?? 8);
    const difficulty = (['leicht', 'normal', 'schwer', 'kartell'].includes(req.body?.difficulty)
      ? req.body.difficulty
      : 'normal') as WorldDifficulty;
    const startingCash = Number(req.body?.startingCash ?? 280);
    const cityProgress = (['neu', 'erweitert', 'voll'].includes(req.body?.cityProgress)
      ? req.body.cityProgress
      : 'neu') as CityProgressPreset;
    const cheatsEnabled = Boolean(req.body?.cheatsEnabled);
    const previewTheme = ([
      'downtown_sunset',
      'harbor_dusk',
      'benzie_crimson',
      'luxury_night',
    ].includes(req.body?.previewTheme)
      ? req.body.previewTheme
      : 'downtown_sunset') as WorldPreviewTheme;

    const world = createWorld({
      ownerId: req.user!.id,
      name,
      description,
      visibility,
      maxPlayers,
      difficulty,
      startingCash,
      cityProgress,
      cheatsEnabled,
      previewTheme,
    });
    res.status(201).json({ world });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Welterstellung fehlgeschlagen.' });
  }
});

app.post('/api/worlds/join-code', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Bitte Einladungscode eingeben.' });
      return;
    }
    const row = getWorldByInviteCode(code);
    if (!row) {
      res.status(404).json({ error: 'Keine Welt mit diesem Code gefunden.' });
      return;
    }
    const worldId = String(row.id);
    ensureWorldMember(worldId, req.user!.id, 'mitglied');
    const summary = getWorldSummary(worldId, req.user!.id, engine.getOnlineCount(worldId));
    io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
    res.json({ world: summary });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Beitritt fehlgeschlagen.' });
  }
});

app.get('/api/worlds/:worldId/lobby', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
    if (!row) {
      res.status(404).json({ error: 'Welt nicht gefunden.' });
      return;
    }

    let role = getMemberRole(worldId, req.user!.id);
    const isPublic = String(row.visibility) === 'public';
    const hasInvite = Boolean(
      db
        .prepare(`SELECT id FROM world_invites WHERE world_id = ? AND to_user_id = ? AND status = 'pending'`)
        .get(worldId, req.user!.id)
    );

    if (!role) {
      if (isPublic || hasInvite) {
        role = ensureWorldMember(worldId, req.user!.id, 'mitglied');
      } else {
        res.status(403).json({ error: 'Diese Welt ist privat. Du benötigst eine Einladung oder einen Code.' });
        return;
      }
    }

    const world = getWorldSummary(worldId, req.user!.id, engine.getOnlineCount(worldId))!;
    const members = listWorldMembers(worldId, (uid) => engine.isUserOnlineInWorld(worldId, uid));
    const pendingInvites = listPendingInvitesForWorld(worldId);
    const room = engine.getRoom(worldId);
    const sharedState = room ? room.shared : loadSharedWorldState(worldId);
    const myPlayerState = room?.players.get(req.user!.id) ?? loadOrCreatePlayerWorldState(worldId, req.user!);

    res.json({
      world,
      members,
      pendingInvites,
      sharedState,
      myPlayerState,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lobby konnte nicht geladen werden.' });
  }
});

app.patch('/api/worlds/:worldId', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const role = getMemberRole(worldId, req.user!.id);
    if (role !== 'besitzer' && role !== 'administrator') {
      res.status(403).json({ error: 'Nur Weltbesitzer oder Administratoren dürfen Einstellungen ändern.' });
      return;
    }

    updateWorldSettings(worldId, {
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      visibility:
        req.body?.visibility === 'public' || req.body?.visibility === 'private'
          ? req.body.visibility
          : undefined,
      maxPlayers: typeof req.body?.maxPlayers === 'number' ? req.body.maxPlayers : undefined,
      cheatsEnabled: typeof req.body?.cheatsEnabled === 'boolean' ? req.body.cheatsEnabled : undefined,
    });
    engine.reloadRoomMeta(worldId);
    const world = getWorldSummary(worldId, req.user!.id, engine.getOnlineCount(worldId));
    io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
    res.json({ world });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Aktualisierung fehlgeschlagen.' });
  }
});

app.delete('/api/worlds/:worldId', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const row = db.prepare('SELECT owner_id FROM worlds WHERE id = ?').get(worldId);
    if (!row) {
      res.status(404).json({ error: 'Welt nicht gefunden.' });
      return;
    }
    if (String(row.owner_id) !== req.user!.id) {
      res.status(403).json({ error: 'Nur der Weltbesitzer kann diese Welt löschen.' });
      return;
    }

    const room = engine.getRoom(worldId);
    if (room) {
      for (const uid of room.players.keys()) {
        engine.leaveWorld(worldId, uid);
      }
    }
    deleteWorldById(worldId);
    io.to(`world:${worldId}`).emit('world:deleted', { worldId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Löschen fehlgeschlagen.' });
  }
});

app.post('/api/worlds/:worldId/reset', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const role = getMemberRole(worldId, req.user!.id);
    if (role !== 'besitzer' && role !== 'administrator') {
      res.status(403).json({ error: 'Nur Besitzer oder Administratoren dürfen die Welt zurücksetzen.' });
      return;
    }

    const room = engine.getRoom(worldId);
    const freshShared = resetWorldData(worldId);
    if (room) {
      room.shared = freshShared;
      for (const [uid] of room.players) {
        const u = getUserById(uid);
        if (u) {
          const freshPlayer = loadOrCreatePlayerWorldState(worldId, u);
          room.players.set(uid, freshPlayer);
          io.to(`user:${uid}`).emit('world:player_sync', { worldId, playerState: freshPlayer });
          io.to(`user:${uid}`).emit('world:teleport', {
            worldId,
            x: freshPlayer.x,
            z: freshPlayer.z,
          });
        }
      }
      io.to(`world:${worldId}`).emit('world:state', { worldId, sharedState: freshShared });
      io.to(`world:${worldId}`).emit('world:toast', {
        worldId,
        text: 'Die Welt wurde vom Administrator zurückgesetzt.',
        tone: 'warn',
      });
    }
    res.json({ ok: true, sharedState: freshShared });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Zurücksetzen fehlgeschlagen.' });
  }
});

app.post('/api/worlds/:worldId/invite', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const role = getMemberRole(worldId, req.user!.id);
    if (role !== 'besitzer' && role !== 'administrator' && role !== 'moderator') {
      res.status(403).json({ error: 'Keine Berechtigung zum Einladen.' });
      return;
    }
    let toUserId = String(req.body?.userId ?? '').trim();
    const username = String(req.body?.username ?? '').trim();
    if (!toUserId && username) {
      const target = findUserByUsername(username);
      if (!target) {
        res.status(404).json({ error: 'Spieler nicht gefunden.' });
        return;
      }
      toUserId = target.id;
    }
    if (!toUserId) {
      res.status(400).json({ error: 'Empfänger fehlt.' });
      return;
    }

    const invite = createWorldInvite(worldId, req.user!.id, toUserId);
    io.to(`user:${toUserId}`).emit('world:invite', invite);
    io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
    res.status(201).json({ invite });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Einladung fehlgeschlagen.' });
  }
});

app.patch('/api/worlds/:worldId/members/:targetUserId', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const targetUserId = String(req.params.targetUserId);
    const myRole = getMemberRole(worldId, req.user!.id);
    if (myRole !== 'besitzer' && myRole !== 'administrator') {
      res.status(403).json({ error: 'Nur Besitzer oder Administratoren dürfen Rollen ändern.' });
      return;
    }

    const targetRole = getMemberRole(worldId, targetUserId);
    if (!targetRole) {
      res.status(404).json({ error: 'Mitglied nicht gefunden.' });
      return;
    }
    if (targetRole === 'besitzer') {
      res.status(400).json({ error: 'Die Besitzer-Rolle kann nicht überschrieben werden.' });
      return;
    }

    const nextRole = String(req.body?.role ?? '') as WorldRole;
    const allowed: WorldRole[] = ['administrator', 'moderator', 'mitglied', 'besucher'];
    if (!allowed.includes(nextRole)) {
      res.status(400).json({ error: 'Ungültige Rolle.' });
      return;
    }

    setWorldMemberRole(worldId, targetUserId, nextRole);
    engine.syncMemberRole(worldId, targetUserId, nextRole);
    io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
    io.to(`user:${targetUserId}`).emit('world:toast', {
      worldId,
      text: `Deine Rolle in der Welt wurde auf „${nextRole}“ geändert.`,
      tone: 'info',
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rollenänderung fehlgeschlagen.' });
  }
});

app.delete('/api/worlds/:worldId/members/:targetUserId', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const worldId = String(req.params.worldId);
    const targetUserId = String(req.params.targetUserId);
    const myRole = getMemberRole(worldId, req.user!.id);
    if (myRole !== 'besitzer' && myRole !== 'administrator' && myRole !== 'moderator') {
      res.status(403).json({ error: 'Keine Berechtigung zum Entfernen von Spielern.' });
      return;
    }

    const targetRole = getMemberRole(worldId, targetUserId);
    if (!targetRole || targetRole === 'besitzer') {
      res.status(400).json({ error: 'Weltbesitzer kann nicht entfernt werden.' });
      return;
    }
    if (myRole === 'moderator' && (targetRole === 'administrator' || targetRole === 'moderator')) {
      res.status(403).json({ error: 'Moderatoren können keine Administratoren oder Moderatoren kicken.' });
      return;
    }

    engine.leaveWorld(worldId, targetUserId);
    removeWorldMember(worldId, targetUserId);
    io.to(`user:${targetUserId}`).emit('world:kicked', { worldId });
    io.to(`world:${worldId}`).emit('world:presence', {
      worldId,
      players: engine.getRemotePresenceList(worldId),
    });
    io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Entfernen fehlgeschlagen.' });
  }
});

// ==========================================
// SOCKET.IO MULTIPLAYER SERVER
// ==========================================

io.use((socket, next) => {
  const token = String(socket.handshake.auth?.token ?? '');
  const user = getUserByToken(token);
  if (!user) {
    next(new Error('Unauthorized'));
    return;
  }
  socket.data.user = user;
  next();
});

io.on('connection', (socket) => {
  const user = socket.data.user as UserAccount;
  socket.join(`user:${user.id}`);

  let set = userSockets.get(user.id);
  if (!set) {
    set = new Set();
    userSockets.set(user.id, set);
  }
  set.add(socket.id);
  notifyFriendsUpdated(user.id);

  let currentWorldId: string | null = null;

  const leaveCurrentRoom = () => {
    if (!currentWorldId) return;
    const wid = currentWorldId;
    currentWorldId = null;
    socket.leave(`world:${wid}`);
    engine.leaveWorld(wid, user.id);
    userActiveWorld.delete(user.id);

    io.to(`world:${wid}`).emit('world:presence', {
      worldId: wid,
      players: engine.getRemotePresenceList(wid),
    });
    io.to(`world:${wid}`).emit('world:lobby_updated', { worldId: wid });
    engine.postSystemChat(wid, `${user.displayName} hat die Welt verlassen.`);
    notifyFriendsUpdated(user.id);
  };

  socket.on('world:join', (payload: { worldId: string }, ack?: (res: unknown) => void) => {
    try {
      const worldId = String(payload?.worldId ?? '');
      const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
      if (!row) {
        ack?.({ error: 'Welt nicht gefunden.' });
        return;
      }

      let role = getMemberRole(worldId, user.id);
      if (!role) {
        if (String(row.visibility) === 'public') {
          role = ensureWorldMember(worldId, user.id, 'mitglied');
        } else {
          ack?.({ error: 'Kein Zugriff auf diese private Welt.' });
          return;
        }
      }

      if (currentWorldId && currentWorldId !== worldId) {
        leaveCurrentRoom();
      }

      const { room, player } = engine.joinWorld(worldId, user);
      currentWorldId = worldId;
      socket.join(`world:${worldId}`);
      userActiveWorld.set(user.id, { worldId, worldName: room.name });

      const world = getWorldSummary(worldId, user.id, engine.getOnlineCount(worldId))!;
      const presence = engine.getRemotePresenceList(worldId);
      const chatHistory = listWorldChat(worldId, 40);

      socket.emit('world:joined', {
        world,
        sharedState: room.shared,
        myPlayerState: player,
        remotePlayers: presence,
        chatHistory,
      });

      io.to(`world:${worldId}`).emit('world:presence', {
        worldId,
        players: presence,
      });
      io.to(`world:${worldId}`).emit('world:lobby_updated', { worldId });
      engine.postSystemChat(worldId, `${user.displayName} ist der Welt beigetreten.`);
      notifyFriendsUpdated(user.id);
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ error: err instanceof Error ? err.message : 'Beitritt fehlgeschlagen.' });
    }
  });

  socket.on('world:leave', () => {
    leaveCurrentRoom();
  });

  socket.on(
    'player:move',
    (payload: { x: number; y: number; z: number; yaw: number; stamina: number; moving: boolean }) => {
      if (!currentWorldId) return;
      engine.updatePlayerTransform(currentWorldId, user.id, payload);
      const room = engine.getRoom(currentWorldId);
      const p = room?.players.get(user.id);
      if (!p) return;
      socket.to(`world:${currentWorldId}`).emit('player:moved', {
        userId: p.userId,
        username: p.username,
        displayName: p.displayName,
        avatarColor: p.avatarColor,
        role: p.role,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        level: p.level,
        wantedStars: p.wantedStars,
        vehicleId: p.vehicleId,
        houseSession: p.houseSession ?? null,
        moving: Boolean(payload.moving),
      });
    }
  );

  socket.on('vehicle:enter', (payload: { vehicleId: string }, ack?: (res: unknown) => void) => {
    if (!currentWorldId) {
      ack?.({ ok: false, error: 'Nicht in einer Welt aktiv.' });
      return;
    }
    const result = engine.enterVehicle(currentWorldId, user.id, String(payload?.vehicleId ?? ''));
    ack?.(result);
    if (result.ok) {
      io.to(`world:${currentWorldId}`).emit('world:presence', {
        worldId: currentWorldId,
        players: engine.getRemotePresenceList(currentWorldId),
      });
    }
  });

  socket.on('vehicle:exit', (payload: { x?: number; z?: number }) => {
    if (!currentWorldId) return;
    engine.exitVehicle(currentWorldId, user.id, payload?.x, payload?.z);
    io.to(`world:${currentWorldId}`).emit('world:presence', {
      worldId: currentWorldId,
      players: engine.getRemotePresenceList(currentWorldId),
    });
  });

  socket.on('vehicle:move', (payload: { vehicleId: string; x: number; z: number; yaw: number }) => {
    if (!currentWorldId) return;
    const ok = engine.updateVehicleTransform(
      currentWorldId,
      user.id,
      String(payload.vehicleId),
      Number(payload.x),
      Number(payload.z),
      Number(payload.yaw)
    );
    if (!ok) return;
    socket.to(`world:${currentWorldId}`).emit('vehicle:moved', {
      vehicleId: payload.vehicleId,
      x: payload.x,
      z: payload.z,
      yaw: payload.yaw,
      driverUserId: user.id,
    });
  });

  socket.on('world:action', (action: WorldActionPayload) => {
    if (!currentWorldId) return;
    engine.executeWorldAction(currentWorldId, user.id, action);
  });

  socket.on('chat:send', (payload: { message: string }) => {
    if (!currentWorldId) return;
    const text = String(payload?.message ?? '').trim().slice(0, 400);
    if (!text) return;

    const room = engine.getRoom(currentWorldId);
    const p = room?.players.get(user.id);
    if (!room || !p) return;

    // Optional slash cheat commands when cheatsEnabled & admin/owner
    if (text.startsWith('/')) {
      const [cmd, arg] = text.split(/\s+/);
      if (cmd === '/givecash') {
        engine.executeWorldAction(currentWorldId, user.id, {
          type: 'cheat_command',
          command: 'give_cash',
          amount: Number(arg || 2500),
        });
        return;
      }
      if (cmd === '/unlockall') {
        engine.executeWorldAction(currentWorldId, user.id, {
          type: 'cheat_command',
          command: 'unlock_all',
        });
        return;
      }
      if (cmd === '/clearheat') {
        engine.executeWorldAction(currentWorldId, user.id, {
          type: 'cheat_command',
          command: 'clear_heat',
        });
        return;
      }
    }

    const entry: ChatMessageEntry = {
      id: `msg_${crypto.randomUUID()}`,
      worldId: currentWorldId,
      userId: user.id,
      username: user.displayName,
      role: p.role,
      message: text,
      createdAt: Date.now(),
    };
    insertWorldChat(entry);
    io.to(`world:${currentWorldId}`).emit('chat:message', entry);
  });

  socket.on(
    'trade:offer',
    (payload: {
      toUserId: string;
      offerItemId: string | null;
      offerQty: number;
      offerCash: number;
      requestItemId: string | null;
      requestQty: number;
      requestCash: number;
    }) => {
      if (!currentWorldId) return;
      try {
        const trade = engine.proposeTrade(currentWorldId, user.id, payload);
        io.to(`user:${trade.toUserId}`).emit('trade:incoming', trade);
        io.to(`user:${user.id}`).emit('world:toast', {
          worldId: currentWorldId,
          text: `Handelsangebot an ${trade.toName} gesendet.`,
          tone: 'info',
        });
      } catch (err) {
        io.to(`user:${user.id}`).emit('world:toast', {
          worldId: currentWorldId,
          text: err instanceof Error ? err.message : 'Handel fehlgeschlagen.',
          tone: 'warn',
        });
      }
    }
  );

  socket.on('trade:respond', (payload: { tradeId: string; accept: boolean }) => {
    if (!currentWorldId) return;
    try {
      engine.respondTrade(currentWorldId, String(payload.tradeId), user.id, Boolean(payload.accept));
    } catch (err) {
      io.to(`user:${user.id}`).emit('world:toast', {
        worldId: currentWorldId,
        text: err instanceof Error ? err.message : 'Handel fehlgeschlagen.',
        tone: 'warn',
      });
    }
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom();
    const s = userSockets.get(user.id);
    if (s) {
      s.delete(socket.id);
      if (s.size === 0) {
        userSockets.delete(user.id);
      }
    }
    notifyFriendsUpdated(user.id);
  });
});

// Keep reference for friend check helper usage if needed
export { areFriends };

// ==========================================
// VITE / STATIC SERVING
// ==========================================

async function bootstrap(): Promise<void> {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build missing. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Syndicat I Multiplayer Server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
