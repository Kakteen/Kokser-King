import React, { useState } from 'react';
import {
  Copy,
  Crown,
  Globe2,
  Lock,
  Play,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  multiplayerClient,
  type FriendEntry,
  type WorldLobbySnapshot,
} from '../game/multiplayerClient';
import type { WorldRole } from '../game/multiplayerTypes';
import { WorldPreviewArt } from './WorldPreviewArt';

const ROLE_META: Record<WorldRole, { label: string; colorClass: string }> = {
  besitzer: { label: 'Weltbesitzer', colorClass: 'border-amber-500/50 bg-amber-500/15 text-amber-300' },
  administrator: { label: 'Administrator', colorClass: 'border-red-500/50 bg-red-500/15 text-red-300' },
  moderator: { label: 'Moderator', colorClass: 'border-sky-500/50 bg-sky-500/15 text-sky-300' },
  mitglied: { label: 'Mitglied', colorClass: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300' },
  besucher: { label: 'Besucher', colorClass: 'border-zinc-700 bg-zinc-800 text-zinc-300' },
};

interface WorldLobbyModalProps {
  lobby: WorldLobbySnapshot;
  currentUserId: string;
  friends: FriendEntry[];
  onClose: () => void;
  onEnterWorld: (worldId: string) => Promise<void>;
  onRefreshLobby: (worldId: string) => Promise<void>;
  onEditWorld: () => void;
  onDeleteWorld: (worldId: string) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'warn' | 'info') => void;
}

export const WorldLobbyModal: React.FC<WorldLobbyModalProps> = ({
  lobby,
  currentUserId,
  friends,
  onClose,
  onEnterWorld,
  onRefreshLobby,
  onEditWorld,
  onDeleteWorld,
  onNotify,
}) => {
  const { world, members, pendingInvites } = lobby;
  const [inviteUsername, setInviteUsername] = useState('');
  const [entering, setEntering] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const myRole = world.myRole ?? 'mitglied';
  const isOwner = world.ownerId === currentUserId || myRole === 'besitzer';
  const isAdmin = isOwner || myRole === 'administrator';
  const canInvite = isAdmin || myRole === 'moderator';

  const handleEnter = async () => {
    setEntering(true);
    try {
      await onEnterWorld(world.id);
    } finally {
      setEntering(false);
    }
  };

  const handleInviteByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    try {
      await multiplayerClient.inviteToWorld(world.id, { username: inviteUsername.trim() });
      setInviteUsername('');
      onNotify('Einladung verschickt!', 'success');
      await onRefreshLobby(world.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Einladung fehlgeschlagen.', 'warn');
    }
  };

  const handleInviteFriend = async (friendId: string, name: string) => {
    try {
      await multiplayerClient.inviteToWorld(world.id, { userId: friendId });
      onNotify(`${name} eingeladen!`, 'success');
      await onRefreshLobby(world.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Einladung fehlgeschlagen.', 'warn');
    }
  };

  const handleRoleChange = async (targetUserId: string, nextRole: WorldRole) => {
    try {
      await multiplayerClient.setMemberRole(world.id, targetUserId, nextRole);
      onNotify('Rolle aktualisiert.', 'success');
      await onRefreshLobby(world.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fehler.', 'warn');
    }
  };

  const handleKick = async (targetUserId: string, name: string) => {
    try {
      await multiplayerClient.kickMember(world.id, targetUserId);
      onNotify(`${name} wurde aus der Welt entfernt.`, 'info');
      await onRefreshLobby(world.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fehler.', 'warn');
    }
  };

  const handleReset = async () => {
    try {
      await multiplayerClient.resetWorld(world.id);
      setConfirmReset(false);
      onNotify('Welt wurde zurückgesetzt.', 'info');
      await onRefreshLobby(world.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fehler.', 'warn');
    }
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(world.inviteCode);
    onNotify(`Einladungscode ${world.inviteCode} kopiert!`, 'info');
  };

  const diffLabels: Record<string, string> = {
    leicht: 'Leicht',
    normal: 'Normal',
    schwer: 'Schwer',
    kartell: 'Kartell-Krieg',
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        {/* Banner Header */}
        <div className="relative h-40 w-full shrink-0 overflow-hidden border-b border-zinc-800">
          <WorldPreviewArt theme={world.previewTheme} className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent" />

          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg border border-white/15 bg-zinc-950/80 p-2 text-zinc-300 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute bottom-4 left-6 right-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                    world.isOnline
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {world.isOnline ? '● Online' : '○ Bereit (Offline)'}
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-zinc-900/90 px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
                  {world.visibility === 'public' ? (
                    <>
                      <Globe2 className="h-3 w-3 text-emerald-400" /> Öffentlich
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-amber-400" /> Privat
                    </>
                  )}
                </span>
                <span className="rounded bg-zinc-900/90 px-2 py-0.5 text-[11px] text-amber-300">
                  Besitzer: {world.ownerName}
                </span>
              </div>
              <h2 className="mt-1 font-['Chakra_Petch'] text-2xl font-bold text-white">
                {world.name}
              </h2>
              {world.description && (
                <p className="text-xs text-zinc-300">{world.description}</p>
              )}
            </div>

            <button
              onClick={handleEnter}
              disabled={entering}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-extrabold text-zinc-950 shadow-xl transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-zinc-950" />
              {entering ? 'Lade Welt...' : 'Welt betreten'}
            </button>
          </div>
        </div>

        {/* Lobby Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-12">
          {/* Left: Members & Roles */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-emerald-400" />
                Mitglieder &amp; Spieler in der Lobby ({world.onlineCount}/{world.maxPlayers} online ·{' '}
                {members.length} gesamt)
              </h3>
            </div>

            <div className="space-y-2">
              {members.map((m) => {
                const roleBadge = ROLE_META[m.role];
                const canManageTarget =
                  m.userId !== currentUserId &&
                  m.role !== 'besitzer' &&
                  (isAdmin || (myRole === 'moderator' && (m.role === 'mitglied' || m.role === 'besucher')));

                return (
                  <div
                    key={m.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/85 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-extrabold text-zinc-950"
                        style={{ backgroundColor: m.avatarColor }}
                      >
                        {m.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{m.displayName}</span>
                          {m.role === 'besitzer' && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${roleBadge.colorClass}`}
                          >
                            {roleBadge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          @{m.username} · Level {m.level ?? 1} ·{' '}
                          <span className={m.online ? 'text-emerald-400' : 'text-zinc-500'}>
                            {m.online ? 'Aktiv in der Stadt' : 'Offline'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {canManageTarget && (
                      <div className="flex items-center gap-2">
                        {isAdmin && (
                          <select
                            value={m.role}
                            onChange={(e) => handleRoleChange(m.userId, e.target.value as WorldRole)}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200"
                          >
                            <option value="administrator">Administrator</option>
                            <option value="moderator">Moderator</option>
                            <option value="mitglied">Mitglied</option>
                            <option value="besucher">Besucher (Nur Ansicht)</option>
                          </select>
                        )}
                        <button
                          onClick={() => handleKick(m.userId, m.displayName)}
                          title="Spieler entfernen"
                          className="rounded-lg border border-red-700/40 bg-red-950/40 p-1.5 text-red-300 hover:bg-red-900/60"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {pendingInvites.length > 0 && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                <div className="text-xs font-bold text-zinc-300">
                  Offene Einladungen ({pendingInvites.length})
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {pendingInvites.map((inv) => (
                    <span
                      key={inv.id}
                      className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300"
                    >
                      {inv.toUser.displayName} (@{inv.toUser.username})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Settings, Invite Code, Friends Invite & Admin Controls */}
          <div className="space-y-4 lg:col-span-5">
            {/* World Settings Card */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Shield className="h-4 w-4 text-amber-400" />
                  Welteinstellungen
                </h3>
                {isAdmin && (
                  <button
                    onClick={onEditWorld}
                    className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Settings className="h-3 w-3" />
                    Bearbeiten
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-zinc-900 p-2.5">
                  <div className="text-[10px] text-zinc-500">Schwierigkeit</div>
                  <div className="font-bold text-white">
                    {diffLabels[world.difficulty] ?? world.difficulty}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900 p-2.5">
                  <div className="text-[10px] text-zinc-500">Spieltag &amp; Startkapital</div>
                  <div className="font-mono-num font-bold text-emerald-400">
                    Tag {lobby.sharedState.day} · ${world.startingCash}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900 p-2.5">
                  <div className="text-[10px] text-zinc-500">Cheats</div>
                  <div className="flex items-center gap-1 font-bold text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    {world.cheatsEnabled ? 'Erlaubt' : 'Deaktiviert'}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900 p-2.5">
                  <div className="text-[10px] text-zinc-500">Einladungscode</div>
                  <button
                    onClick={copyCode}
                    className="font-mono-num flex items-center gap-1.5 font-bold text-sky-300 hover:text-sky-200"
                  >
                    {world.inviteCode}
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Invite Friends / Players */}
            {canInvite && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Send className="h-4 w-4 text-emerald-400" />
                  Freunde einladen
                </h3>
                <form onSubmit={handleInviteByUsername} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={inviteUsername}
                    onChange={(e) => setInviteUsername(e.target.value)}
                    placeholder="Spielername..."
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                  >
                    Einladen
                  </button>
                </form>

                {friends.length > 0 && (
                  <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {friends.map((f) => {
                      const alreadyMember = members.some((m) => m.userId === f.user.id);
                      return (
                        <div
                          key={f.user.id}
                          className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/75 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                f.online ? 'bg-emerald-400' : 'bg-zinc-600'
                              }`}
                            />
                            <span className="font-medium text-white">{f.user.displayName}</span>
                          </div>
                          {alreadyMember ? (
                            <span className="text-[10px] text-zinc-500">Mitglied</span>
                          ) : (
                            <button
                              onClick={() => handleInviteFriend(f.user.id, f.user.displayName)}
                              className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30"
                            >
                              Einladen
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Danger Zone for Owner / Admin */}
            {isAdmin && (
              <div className="rounded-xl border border-red-900/40 bg-red-950/15 p-4">
                <div className="text-xs font-bold text-red-300">Verwaltung</div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {!confirmReset ? (
                    <button
                      onClick={() => setConfirmReset(true)}
                      className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                      Welt zurücksetzen
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleReset}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950"
                      >
                        Reset bestätigen
                      </button>
                      <button
                        onClick={() => setConfirmReset(false)}
                        className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300"
                      >
                        Abbrechen
                      </button>
                    </div>
                  )}

                  {isOwner &&
                    (!confirmDelete ? (
                      <button
                        onClick={() => setConfirmDelete(true)}
                        className="flex items-center gap-1.5 rounded-lg border border-red-800/60 bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Welt löschen
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onDeleteWorld(world.id)}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Endgültig löschen
                        </button>
                        <button
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300"
                        >
                          Abbrechen
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
