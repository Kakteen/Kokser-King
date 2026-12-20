import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Car,
  Check,
  DoorOpen,
  MessageSquare,
  Send,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ITEMS } from '../game/gameData';
import type {
  ChatMessageEntry,
  RemotePlayerPresence,
  TradeOfferPayload,
  WorldInviteEntry,
  WorldSummary,
  WorldVehicleState,
} from '../game/multiplayerTypes';
import { isVehicleAccessAllowed } from '../game/vehiclesData';

interface ChatOverlayProps {
  messages: ChatMessageEntry[];
  open: boolean;
  onToggleOpen: () => void;
  onSendMessage: (text: string) => void;
  cheatsEnabled: boolean;
  isAdmin: boolean;
  isTouchMode?: boolean;
  isCompactPhone?: boolean;
}

export const WorldChatBox: React.FC<ChatOverlayProps> = ({
  messages,
  open,
  onToggleOpen,
  onSendMessage,
  cheatsEnabled,
  isAdmin,
  isTouchMode = false,
  isCompactPhone = false,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft.trim());
    setDraft('');
  };

  const recent = messages.slice(-6);

  return (
    <div
      className={`fixed z-20 ${
        isTouchMode
          ? isCompactPhone
            ? 'left-3 top-36 w-56 max-w-[60vw]'
            : 'left-4 top-44 w-72 max-w-[70vw]'
          : 'bottom-48 left-4 w-80 max-w-[85vw]'
      }`}
    >
      {!open ? (
        <div className="flex flex-col gap-1">
          {recent.length > 0 && !(isTouchMode && isCompactPhone) && (
            <div className="pointer-events-none space-y-0.5 rounded-lg border border-white/10 bg-zinc-950/75 px-2.5 py-2 text-[11px]">
              {recent.slice(-4).map((m) => (
                <div key={m.id} className="truncate">
                  {m.role === 'system' ? (
                    <span className="italic text-amber-300/90">{m.message}</span>
                  ) : (
                    <>
                      <span className="font-bold text-emerald-300">{m.username}: </span>
                      <span className="text-zinc-200">{m.message}</span>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          <button
            onClick={onToggleOpen}
            className="pointer-events-auto flex min-h-[36px] w-fit items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950/85 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-900"
          >
            <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
            {isTouchMode ? 'Chat' : 'Chat öffnen [T]'}
          </button>
        </div>
      ) : (
        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
              Welt-Chat
            </div>
            <button
              onClick={onToggleOpen}
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div ref={listRef} className="max-h-44 space-y-1.5 overflow-y-auto px-3 py-2 text-xs">
            {messages.length === 0 ? (
              <div className="text-[11px] text-zinc-500">Noch keine Nachrichten.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="break-words leading-snug">
                  {m.role === 'system' ? (
                    <span className="italic text-amber-300">{m.message}</span>
                  ) : (
                    <>
                      <span className="font-bold text-emerald-300">{m.username}: </span>
                      <span className="text-zinc-100">{m.message}</span>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          {cheatsEnabled && isAdmin && (
            <div className="border-t border-zinc-800 bg-amber-950/20 px-3 py-1 text-[10px] text-amber-300/90">
              Admin-Cheats: /givecash 2500 · /unlockall · /clearheat
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex border-t border-zinc-800 p-1.5">
            <input
              ref={inputRef}
              type="text"
              maxLength={350}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onToggleOpen();
                }
              }}
              placeholder="Nachricht schreiben..."
              className="flex-1 bg-transparent px-2 py-1 text-xs text-white outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-bold text-zinc-950 hover:bg-sky-400"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

interface TradeModalProps {
  targetPlayer: RemotePlayerPresence | null;
  myCash: number;
  myBackpack: Record<string, number>;
  incomingTrade: TradeOfferPayload | null;
  onClose: () => void;
  onSendOffer: (payload: {
    toUserId: string;
    offerItemId: string | null;
    offerQty: number;
    offerCash: number;
    requestItemId: string | null;
    requestQty: number;
    requestCash: number;
  }) => void;
  onRespondIncoming: (tradeId: string, accept: boolean) => void;
}

export const PlayerTradeModal: React.FC<TradeModalProps> = ({
  targetPlayer,
  myCash,
  myBackpack,
  incomingTrade,
  onClose,
  onSendOffer,
  onRespondIncoming,
}) => {
  const myItems = Object.entries(myBackpack).filter(([, q]) => q > 0);
  const allItemEntries = Object.values(ITEMS);

  const [offerItemId, setOfferItemId] = useState<string>(myItems[0]?.[0] ?? '');
  const [offerQty, setOfferQty] = useState<number>(myItems[0] ? 1 : 0);
  const [offerCash, setOfferCash] = useState<number>(0);

  const [requestItemId, setRequestItemId] = useState<string>('');
  const [requestQty, setRequestQty] = useState<number>(0);
  const [requestCash, setRequestCash] = useState<number>(0);

  if (incomingTrade) {
    const offerItemName = incomingTrade.offerItemId
      ? ITEMS[incomingTrade.offerItemId]?.name ?? incomingTrade.offerItemId
      : null;
    const reqItemName = incomingTrade.requestItemId
      ? ITEMS[incomingTrade.requestItemId]?.name ?? incomingTrade.requestItemId
      : null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-md rounded-2xl border border-emerald-500/50 bg-zinc-900 p-5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <ArrowLeftRight className="h-4 w-4 text-emerald-400" />
              Handelsangebot von {incomingTrade.fromName}
            </h3>
            <button onClick={() => onRespondIncoming(incomingTrade.id, false)} className="text-zinc-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-emerald-700/40 bg-emerald-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-emerald-400">Du erhältst</div>
              <div className="mt-1.5 space-y-1 font-semibold text-white">
                {offerItemName && incomingTrade.offerQty > 0 && (
                  <div>
                    {incomingTrade.offerQty}x {offerItemName}
                  </div>
                )}
                {incomingTrade.offerCash > 0 && (
                  <div className="text-emerald-300">+${incomingTrade.offerCash} Bargeld</div>
                )}
                {!offerItemName && incomingTrade.offerCash === 0 && (
                  <div className="text-zinc-500">Nichts</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-amber-400">Du gibst ab</div>
              <div className="mt-1.5 space-y-1 font-semibold text-white">
                {reqItemName && incomingTrade.requestQty > 0 && (
                  <div>
                    {incomingTrade.requestQty}x {reqItemName}
                  </div>
                )}
                {incomingTrade.requestCash > 0 && (
                  <div className="text-amber-300">-${incomingTrade.requestCash} Bargeld</div>
                )}
                {!reqItemName && incomingTrade.requestCash === 0 && (
                  <div className="text-zinc-500">Nichts (Geschenk)</div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              onClick={() => onRespondIncoming(incomingTrade.id, false)}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
            >
              Ablehnen
            </button>
            <button
              onClick={() => onRespondIncoming(incomingTrade.id, true)}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
            >
              <Check className="h-3.5 w-3.5" />
              Handel annehmen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!targetPlayer) return null;

  const maxSelectedQty = offerItemId ? myBackpack[offerItemId] ?? 0 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <ArrowLeftRight className="h-4 w-4 text-sky-400" />
            Handel mit {targetPlayer.displayName}
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Your Offer */}
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
            <div className="text-xs font-bold text-emerald-400">Dein Angebot</div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Item abgeben</label>
              <select
                value={offerItemId}
                onChange={(e) => {
                  setOfferItemId(e.target.value);
                  setOfferQty(e.target.value ? 1 : 0);
                }}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Kein Item</option>
                {myItems.map(([id, qty]) => (
                  <option key={id} value={id}>
                    {ITEMS[id]?.name ?? id} ({qty}x)
                  </option>
                ))}
              </select>
            </div>
            {offerItemId && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Menge (max. {maxSelectedQty})
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxSelectedQty}
                  value={offerQty}
                  onChange={(e) => setOfferQty(Math.max(0, Math.min(maxSelectedQty, Number(e.target.value))))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Bargeld geben (max. ${myCash})
              </label>
              <input
                type="number"
                min={0}
                max={myCash}
                value={offerCash}
                onChange={(e) => setOfferCash(Math.max(0, Math.min(myCash, Number(e.target.value))))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          {/* Your Request */}
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
            <div className="text-xs font-bold text-amber-400">Deine Forderung (optional)</div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Gewünschtes Item</label>
              <select
                value={requestItemId}
                onChange={(e) => {
                  setRequestItemId(e.target.value);
                  setRequestQty(e.target.value ? 1 : 0);
                }}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Kein Item</option>
                {allItemEntries.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            {requestItemId && (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Menge</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={requestQty}
                  onChange={(e) => setRequestQty(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Bargeld fordern ($)</label>
              <input
                type="number"
                min={0}
                max={50000}
                value={requestCash}
                onChange={(e) => setRequestCash(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-300"
          >
            Abbrechen
          </button>
          <button
            onClick={() => {
              onSendOffer({
                toUserId: targetPlayer.userId,
                offerItemId: offerItemId || null,
                offerQty,
                offerCash,
                requestItemId: requestItemId || null,
                requestQty,
                requestCash,
              });
              onClose();
            }}
            className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-sky-400"
          >
            Angebot senden
          </button>
        </div>
      </div>
    </div>
  );
};

interface MultiplayerTopBarProps {
  world: WorldSummary;
  remotePlayers: RemotePlayerPresence[];
  activeVehicle: WorldVehicleState | null;
  nearestVehicle: WorldVehicleState | null;
  nearestPlayer: RemotePlayerPresence | null;
  currentUserId?: string;
  isTouchMode?: boolean;
  onExitToLobby: () => void;
  onOpenFriends: () => void;
  onTradeWithPlayer?: (player: RemotePlayerPresence) => void;
  onCheatAction?: (cmd: 'give_cash' | 'unlock_all' | 'clear_heat') => void;
}

export const MultiplayerTopBar: React.FC<MultiplayerTopBarProps> = ({
  world,
  remotePlayers,
  activeVehicle,
  nearestVehicle,
  nearestPlayer,
  currentUserId = '',
  isTouchMode = false,
  onExitToLobby,
  onOpenFriends,
  onTradeWithPlayer,
  onCheatAction,
}) => {
  const isAdmin = world.myRole === 'besitzer' || world.myRole === 'administrator';

  return (
    <>
      <div className="fixed left-1/2 top-12 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/15 bg-zinc-950/80 px-3 py-1 text-[11px] shadow-xl">
        <span className="font-bold text-amber-300">{world.name}</span>
        <span className="text-zinc-600">·</span>
        <span className="flex items-center gap-1 text-emerald-300">
          <Users className="h-3 w-3" />
          <span className="font-mono-num">
            {remotePlayers.length}/{world.maxPlayers}
          </span>
        </span>
        {world.myRole === 'besucher' && (
          <>
            <span className="text-zinc-600">·</span>
            <span className="flex items-center gap-1 text-zinc-400">
              <Shield className="h-3 w-3" /> Besucher
            </span>
          </>
        )}
        <span className="text-zinc-600">·</span>
        <button
          onClick={onOpenFriends}
          className="font-semibold text-sky-300 hover:text-sky-200"
        >
          Freunde
        </button>
        {world.cheatsEnabled && isAdmin && onCheatAction && (
          <>
            <span className="text-zinc-600">·</span>
            <button
              onClick={() => onCheatAction('give_cash')}
              title="Cheat: +$2.500"
              className="flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
            >
              <Sparkles className="h-3 w-3" /> +$2.5k
            </button>
          </>
        )}
        <span className="text-zinc-600">·</span>
        <button
          onClick={onExitToLobby}
          className="flex items-center gap-1 font-semibold text-zinc-300 hover:text-white"
        >
          <DoorOpen className="h-3 w-3" />
          Lobby
        </button>
      </div>

      {/* Contextual Vehicle / Trade Prompts (keyboard badges hidden in touch mode; trade button clickable on touch) */}
      {((!isTouchMode && (activeVehicle || nearestVehicle)) || (nearestPlayer && !activeVehicle)) && (
        <div
          className={`fixed left-1/2 z-20 flex -translate-x-1/2 gap-2 ${
            isTouchMode ? 'bottom-28 pointer-events-auto' : 'bottom-44 pointer-events-none'
          }`}
        >
          {!isTouchMode && activeVehicle ? (
            <div className="flex items-center gap-2 rounded-lg border border-sky-500/70 bg-zinc-950/90 px-3.5 py-1.5 text-xs text-white shadow-xl">
              <Car className="h-4 w-4 text-sky-400" />
              <span className="font-bold">{activeVehicle.name}</span>
              <span className="font-mono-num rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold">
                F
              </span>
              <span className="text-zinc-300">Aussteigen</span>
            </div>
          ) : !isTouchMode && nearestVehicle ? (
            (() => {
              const allowed = isVehicleAccessAllowed(nearestVehicle, currentUserId, Date.now());
              return (
                <div
                  className={`flex items-center gap-2 rounded-lg border bg-zinc-950/90 px-3.5 py-1.5 text-xs text-white shadow-xl ${
                    allowed ? 'border-emerald-500/70' : 'border-rose-500/80'
                  }`}
                >
                  <Car className={`h-4 w-4 ${allowed ? 'text-emerald-400' : 'text-rose-400'}`} />
                  <span className="font-bold">{nearestVehicle.name}</span>
                  <span
                    className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      allowed ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    F
                  </span>
                  <span className={allowed ? 'text-zinc-300' : 'text-rose-300'}>
                    {nearestVehicle.driverName
                      ? `Besetzt (${nearestVehicle.driverName})`
                      : allowed
                        ? 'Einsteigen'
                        : 'Verschlossen (nicht deins)'}
                  </span>
                </div>
              );
            })()
          ) : null}

          {nearestPlayer && !activeVehicle && (
            isTouchMode && onTradeWithPlayer ? (
              <button
                type="button"
                onClick={() => onTradeWithPlayer(nearestPlayer)}
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-500/80 bg-zinc-950/95 px-4 py-2 text-xs text-white shadow-xl active:scale-95"
              >
                <ArrowLeftRight className="h-4 w-4 text-amber-400" />
                <span className="font-bold">{nearestPlayer.displayName}</span>
                <span className="text-amber-300 font-semibold">Handeln</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/70 bg-zinc-950/90 px-3.5 py-1.5 text-xs text-white shadow-xl">
                <ArrowLeftRight className="h-4 w-4 text-amber-400" />
                <span className="font-bold">{nearestPlayer.displayName}</span>
                <span className="font-mono-num rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold">
                  G
                </span>
                <span className="text-zinc-300">Handeln</span>
              </div>
            )
          )}
        </div>
      )}
    </>
  );
};

export const LiveInvitePopup: React.FC<{
  invites: WorldInviteEntry[];
  onAccept: (invite: WorldInviteEntry) => void;
  onDecline: (inviteId: string) => void;
}> = ({ invites, onAccept, onDecline }) => {
  if (invites.length === 0) return null;
  const inv = invites[0];

  return (
    <div className="fixed left-4 top-28 z-50 w-80 rounded-xl border border-amber-500/70 bg-zinc-950/95 p-3.5 shadow-2xl">
      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
        Welteinladung erhalten
      </div>
      <div className="mt-1 text-sm font-bold text-white">{inv.worldName}</div>
      <div className="text-xs text-zinc-300">
        <span className="font-semibold text-amber-300">{inv.fromUser.displayName}</span> lädt dich ein.
      </div>
      <div className="mt-3 flex gap-2">
        <button
          onClick={() => onAccept(inv)}
          className="flex-1 rounded-lg bg-emerald-500 py-1.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
        >
          Annehmen
        </button>
        <button
          onClick={() => onDecline(inv.id)}
          className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
        >
          Ablehnen
        </button>
      </div>
    </div>
  );
};
