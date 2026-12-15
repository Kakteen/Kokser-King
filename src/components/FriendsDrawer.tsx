import React, { useState } from 'react';
import {
  Check,
  Gamepad2,
  MailCheck,
  Search,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  multiplayerClient,
  type FriendEntry,
  type FriendRequestEntry,
  type UserAccount,
  type WorldInviteEntry,
} from '../game/multiplayerClient';
import { WorldPreviewArt } from './WorldPreviewArt';

interface FriendsDrawerProps {
  friends: FriendEntry[];
  incomingRequests: FriendRequestEntry[];
  outgoingRequests: FriendRequestEntry[];
  worldInvites: WorldInviteEntry[];
  activeWorldIdForInvite?: string | null;
  activeWorldNameForInvite?: string | null;
  onRefreshAll: () => Promise<void>;
  onJoinWorldById: (worldId: string) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'warn' | 'info') => void;
}

export const FriendsDrawer: React.FC<FriendsDrawerProps> = ({
  friends,
  incomingRequests,
  outgoingRequests,
  worldInvites,
  activeWorldIdForInvite,
  activeWorldNameForInvite,
  onRefreshAll,
  onJoinWorldById,
  onNotify,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<UserAccount[]>([]);
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim().length < 2) return;
    setSearching(true);
    try {
      const users = await multiplayerClient.searchUsers(searchTerm);
      setSearchResults(users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Suche fehlgeschlagen.', 'warn');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (username: string) => {
    try {
      await multiplayerClient.sendFriendRequest(username);
      onNotify(`Freundschaftsanfrage an ${username} gesendet.`, 'success');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Anfrage fehlgeschlagen.', 'warn');
    }
  };

  const handleRespondRequest = async (requestId: string, accept: boolean) => {
    try {
      await multiplayerClient.respondFriendRequest(requestId, accept);
      onNotify(accept ? 'Freund hinzugefügt!' : 'Anfrage abgelehnt.', accept ? 'success' : 'info');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fehler.', 'warn');
    }
  };

  const handleRespondInvite = async (invite: WorldInviteEntry, accept: boolean) => {
    try {
      const res = await multiplayerClient.respondInvite(invite.id, accept);
      await onRefreshAll();
      if (accept && res.accepted) {
        onNotify(`Einladung zu „${invite.worldName}“ angenommen!`, 'success');
        await onJoinWorldById(res.worldId);
      } else {
        onNotify('Einladung abgelehnt.', 'info');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Einladung konnte nicht bearbeitet werden.', 'warn');
    }
  };

  const handleInviteFriend = async (friend: FriendEntry) => {
    if (!activeWorldIdForInvite) return;
    try {
      await multiplayerClient.inviteToWorld(activeWorldIdForInvite, { userId: friend.user.id });
      onNotify(`${friend.user.displayName} in „${activeWorldNameForInvite}“ eingeladen!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Einladung fehlgeschlagen.', 'warn');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Column: Search + Incoming Invites & Requests */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <UserPlus className="h-4 w-4 text-emerald-400" />
            Spieler suchen &amp; hinzufügen
          </h3>
          <form onSubmit={handleSearch} className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Spielername eingeben..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              Suchen
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="mt-3 space-y-2">
              {searchResults.map((u) => {
                const isAlreadyFriend = friends.some((f) => f.user.id === u.id);
                return (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: u.avatarColor }}
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{u.displayName}</div>
                        <div className="text-[10px] text-zinc-400">@{u.username}</div>
                      </div>
                    </div>
                    {isAlreadyFriend ? (
                      <span className="text-[11px] font-semibold text-emerald-400">Befreundet</span>
                    ) : (
                      <button
                        onClick={() => handleSendRequest(u.username)}
                        className="rounded bg-zinc-800 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-zinc-700"
                      >
                        + Anfrage
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Incoming World Invites */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-300">
            <MailCheck className="h-4 w-4" />
            Welteinladungen ({worldInvites.length})
          </h3>
          {worldInvites.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Keine offenen Welteinladungen.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {worldInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="overflow-hidden rounded-lg border border-amber-500/40 bg-zinc-950"
                >
                  <WorldPreviewArt theme={inv.previewTheme} className="h-16 w-full" />
                  <div className="flex items-center justify-between gap-2 p-3">
                    <div>
                      <div className="text-xs font-bold text-white">{inv.worldName}</div>
                      <div className="text-[11px] text-zinc-400">
                        Eingeladen von <span className="text-amber-300">{inv.fromUser.displayName}</span>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleRespondInvite(inv, true)}
                        className="flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Beitreten
                      </button>
                      <button
                        onClick={() => handleRespondInvite(inv, false)}
                        className="rounded bg-zinc-800 p-1.5 text-zinc-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Friend Requests */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <UserCheck className="h-4 w-4 text-sky-400" />
            Freundschaftsanfragen ({incomingRequests.length})
          </h3>
          {incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Keine offenen Anfragen.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-zinc-950 px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{req.fromUser.displayName}</div>
                    <div className="text-[10px] text-zinc-400">@{req.fromUser.username} möchte befreundet sein</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleRespondRequest(req.id, true)}
                      className="rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
                    >
                      Annehmen
                    </button>
                    <button
                      onClick={() => handleRespondRequest(req.id, false)}
                      className="rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700"
                    >
                      Ablehnen
                    </button>
                  </div>
                </div>
              ))}
              {outgoingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-400"
                >
                  <span>Gesendet an {req.toUser.displayName}</span>
                  <span className="text-[10px] text-zinc-500">Ausstehend</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Friends List */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-emerald-400" />
            Freundesliste ({friends.length})
          </h3>
          <span className="text-xs text-emerald-400">
            {friends.filter((f) => f.online).length} Online
          </span>
        </div>

        {friends.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-400">
            Noch keine Freunde hinzugefügt. Suche links nach einem Spielernamen und sende eine Anfrage!
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {friends.map((f) => (
              <div
                key={f.user.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/85 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-extrabold text-zinc-950"
                    style={{ backgroundColor: f.user.avatarColor }}
                  >
                    {f.user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{f.user.displayName}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          f.online
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            f.online ? 'bg-emerald-400' : 'bg-zinc-500'
                          }`}
                        />
                        {f.online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      @{f.user.username}
                      {f.currentWorldName ? ` · Spielt in „${f.currentWorldName}“` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeWorldIdForInvite && (
                    <button
                      onClick={() => handleInviteFriend(f)}
                      className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Einladen
                    </button>
                  )}
                  {f.currentWorldId && (
                    <button
                      onClick={() => onJoinWorldById(f.currentWorldId!)}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      Direkt beitreten
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
