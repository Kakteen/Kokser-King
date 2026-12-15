import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Compass,
  Crown,
  Edit3,
  Globe2,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  FriendEntry,
  FriendRequestEntry,
  UserAccount,
  WorldInviteEntry,
  WorldSummary,
} from '../game/multiplayerTypes';
import { FriendsDrawer } from './FriendsDrawer';
import { WorldPreviewArt } from './WorldPreviewArt';

interface MainMenuWorldsProps {
  user: UserAccount;
  myWorlds: WorldSummary[];
  publicWorlds: WorldSummary[];
  friends: FriendEntry[];
  incomingRequests: FriendRequestEntry[];
  outgoingRequests: FriendRequestEntry[];
  worldInvites: WorldInviteEntry[];
  onOpenCreateWorld: () => void;
  onOpenLobby: (worldId: string) => Promise<void>;
  onQuickEnterWorld: (worldId: string) => Promise<void>;
  onEditWorld: (world: WorldSummary) => void;
  onDeleteWorld: (worldId: string) => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onPlayOfflineSolo: () => void;
  onLogout: () => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'warn' | 'info') => void;
}

function formatDateDe(ts: number): string {
  return new Date(ts).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTimeDe(ts: number): string {
  return new Date(ts).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MainMenuWorlds: React.FC<MainMenuWorldsProps> = ({
  user,
  myWorlds,
  publicWorlds,
  friends,
  incomingRequests,
  outgoingRequests,
  worldInvites,
  onOpenCreateWorld,
  onOpenLobby,
  onQuickEnterWorld,
  onEditWorld,
  onDeleteWorld,
  onJoinByCode,
  onRefreshAll,
  onPlayOfflineSolo,
  onLogout,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'mine' | 'public' | 'friends'>('mine');
  const [inviteCode, setInviteCode] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pendingBadge = incomingRequests.length + worldInvites.length;

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    await onJoinByCode(inviteCode.trim());
    setInviteCode('');
  };

  const renderWorldTile = (world: WorldSummary, isPublicView: boolean) => {
    const isOwner = world.ownerId === user.id || world.myRole === 'besitzer';
    const isAdmin = isOwner || world.myRole === 'administrator';

    return (
      <div
        key={world.id}
        className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/90 shadow-xl transition hover:border-zinc-600"
      >
        <div className="relative h-40 w-full overflow-hidden">
          <WorldPreviewArt theme={world.previewTheme} className="h-full w-full" />
          <div className="absolute left-3 top-3 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold shadow ${
                world.isOnline
                  ? 'bg-emerald-500/90 text-zinc-950'
                  : 'bg-zinc-950/85 text-zinc-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  world.isOnline ? 'bg-zinc-950' : 'bg-zinc-500'
                }`}
              />
              {world.isOnline ? 'Online' : 'Offline'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950/85 px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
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
          </div>

          <div className="absolute right-3 top-3 rounded-md bg-zinc-950/85 px-2 py-0.5 text-[11px] font-bold text-white">
            <span className="font-mono-num">
              {world.onlineCount}/{world.maxPlayers}
            </span>{' '}
            Spieler
          </div>

          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between">
            <div>
              <h3 className="font-['Chakra_Petch'] text-lg font-bold text-white drop-shadow">
                {world.name}
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                <Crown className="h-3 w-3" />
                <span>Besitzer: {world.ownerName}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            {world.description ? (
              <p className="line-clamp-2 text-xs text-zinc-300">{world.description}</p>
            ) : (
              <p className="text-xs italic text-zinc-500">Keine Weltbeschreibung hinterlegt.</p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5 rounded-lg bg-zinc-950/75 px-2.5 py-1.5">
                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                <span>Erstellt: {formatDateDe(world.createdAt)}</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-zinc-950/75 px-2.5 py-1.5">
                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                <span>Besuch: {formatDateTimeDe(world.lastPlayedAt)}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
            <button
              onClick={() => onOpenLobby(world.id)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400"
            >
              <Play className="h-3.5 w-3.5 fill-zinc-950" />
              {isPublicView ? 'Lobby öffnen' : 'Öffnen'}
            </button>

            {!isPublicView && (
              <button
                onClick={() => onQuickEnterWorld(world.id)}
                title="Direkt betreten"
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs font-bold text-white hover:bg-zinc-700"
              >
                Start
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => onEditWorld(world)}
                title="Welt bearbeiten"
                className="rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              onClick={() => onOpenLobby(world.id)}
              title="Freunde einladen"
              className="rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-amber-300 hover:bg-zinc-800"
            >
              <Send className="h-3.5 w-3.5" />
            </button>

            {isOwner &&
              (confirmDeleteId === world.id ? (
                <button
                  onClick={async () => {
                    await onDeleteWorld(world.id);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-lg bg-red-600 px-2.5 py-2 text-[11px] font-bold text-white"
                >
                  Löschen?
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDeleteId(world.id)}
                  title="Welt löschen"
                  className="rounded-lg border border-red-900/50 bg-red-950/30 p-2 text-red-300 hover:bg-red-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Top Navigation Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900/95 px-6 py-4">
        <div className="flex items-center gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 font-['Chakra_Petch'] text-lg font-extrabold text-zinc-950 shadow-lg">
            S1
          </div>
          <div>
            <h1 className="font-['Chakra_Petch'] text-xl font-bold tracking-tight text-white">
              MEINE WELTEN
            </h1>
            <p className="text-xs text-zinc-400">
              Syndicat I · Dauerhaft gespeicherte Online-Städte &amp; Multiplayer-Lobbys
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Join by Code */}
          <form onSubmit={handleCodeSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                maxLength={8}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Einladungscode..."
                className="font-mono-num w-36 rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-8 pr-2.5 text-xs text-white outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-zinc-700"
            >
              Beitreten
            </button>
          </form>

          <button
            onClick={onOpenCreateWorld}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 shadow-lg transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Neue Welt erstellen
          </button>

          <button
            onClick={onPlayOfflineSolo}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-white"
          >
            Lokal Solo
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: user.avatarColor }}
            />
            <span className="text-xs font-bold text-white">{user.displayName}</span>
            <button
              onClick={onLogout}
              title="Abmelden"
              className="ml-1 text-zinc-500 hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Tabs Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/50 px-6 py-2.5">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('mine')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'mine'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Compass className="h-4 w-4" />
            Meine Welten ({myWorlds.length})
          </button>
          <button
            onClick={() => setActiveTab('public')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'public'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Globe2 className="h-4 w-4" />
            Öffentliche Welten entdecken ({publicWorlds.length})
          </button>
          <button
            onClick={() => setActiveTab('friends')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'friends'
                ? 'bg-sky-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Users className="h-4 w-4" />
            Freunde &amp; Einladungen
            {pendingBadge > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {pendingBadge}
              </span>
            )}
          </button>
        </div>

        <button
          onClick={onRefreshAll}
          className="text-xs font-semibold text-zinc-400 hover:text-white"
        >
          Aktualisieren
        </button>
      </div>

      {/* Scrollable Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-7xl">
          {activeTab === 'mine' && (
            <>
              {myWorlds.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-12 text-center">
                  <Compass className="h-12 w-12 text-amber-400" />
                  <h2 className="mt-4 font-['Chakra_Petch'] text-xl font-bold text-white">
                    Noch keine eigene Spielwelt vorhanden
                  </h2>
                  <p className="mt-2 max-w-md text-xs text-zinc-400">
                    Erstelle deine erste dauerhafte Multiplayer-Welt, tritt über einen Einladungscode bei oder entdecke öffentliche Städte anderer Spieler.
                  </p>
                  <div className="mt-6 flex gap-3">
                    <button
                      onClick={onOpenCreateWorld}
                      className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
                    >
                      <Plus className="h-4 w-4" />
                      Erste Welt erstellen
                    </button>
                    <button
                      onClick={() => setActiveTab('public')}
                      className="rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-700"
                    >
                      Öffentliche Welten ansehen
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {myWorlds.map((w) => renderWorldTile(w, false))}
                </div>
              )}
            </>
          )}

          {activeTab === 'public' && (
            <>
              {publicWorlds.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-12 text-center text-xs text-zinc-400">
                  Aktuell gibt es noch keine öffentlichen Welten. Erstelle eine Welt mit Sichtbarkeit „Öffentlich“!
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {publicWorlds.map((w) => renderWorldTile(w, true))}
                </div>
              )}
            </>
          )}

          {activeTab === 'friends' && (
            <FriendsDrawer
              friends={friends}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              worldInvites={worldInvites}
              activeWorldIdForInvite={myWorlds[0]?.id ?? null}
              activeWorldNameForInvite={myWorlds[0]?.name ?? null}
              onRefreshAll={onRefreshAll}
              onJoinWorldById={onOpenLobby}
              onNotify={onNotify}
            />
          )}
        </div>
      </main>
    </div>
  );
};
