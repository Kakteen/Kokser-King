import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  MapPin,
  MessageSquare,
  Send,
  ThumbsDown,
  TrendingUp,
} from 'lucide-react';
import { DISTRICTS, ITEMS } from '../game/gameData';
import { formatGameHour, getPersonalityLabel } from '../game/phoneApps';
import type { CustomerOrderThread, GameState } from '../game/types';
import { NpcAvatar } from './NpcAvatar';

interface PhoneMessagesAppProps {
  state: GameState;
  onRespondChat: (
    threadId: string,
    action: 'accept' | 'counter' | 'decline',
    proposedTotal?: number,
    proposedHour?: number
  ) => void;
  onMarkRead: (threadId?: string) => void;
  onOpenOrdersOrMap: (tab: 'orders' | 'map') => void;
}

const QUARTER_HOURS: number[] = Array.from({ length: 96 }, (_, i) => (i * 0.25) % 24);

function getStatusMeta(status: CustomerOrderThread['status']): {
  label: string;
  colorClass: string;
} {
  switch (status) {
    case 'pending':
      return { label: 'Neue Anfrage', colorClass: 'text-emerald-400' };
    case 'negotiating':
      return { label: 'Verhandlung', colorClass: 'text-amber-400' };
    case 'accepted':
      return { label: 'Auftrag aktiv', colorClass: 'text-sky-400' };
    case 'completed':
      return { label: 'Geliefert', colorClass: 'text-emerald-300' };
    case 'rejected':
      return { label: 'Abgelehnt', colorClass: 'text-zinc-400' };
    case 'failed':
      return { label: 'Gescheitert', colorClass: 'text-red-400' };
    case 'expired':
      return { label: 'Abgelaufen', colorClass: 'text-zinc-500' };
  }
}

export const PhoneMessagesApp: React.FC<PhoneMessagesAppProps> = ({
  state,
  onRespondChat,
  onMarkRead,
  onOpenOrdersOrMap,
}) => {
  const chats = useMemo(
    () =>
      [...(state.customerChats ?? [])].sort((a, b) => {
        const openA = a.status === 'pending' || a.status === 'negotiating' ? 1 : 0;
        const openB = b.status === 'pending' || b.status === 'negotiating' ? 1 : 0;
        if (openA !== openB) return openB - openA;
        return b.updatedAt - a.updatedAt;
      }),
    [state.customerChats]
  );

  const [filter, setFilter] = useState<'all' | 'open' | 'active'>('all');
  const [selectedId, setSelectedId] = useState<string>(() => chats[0]?.id ?? '');

  const filteredChats = useMemo(() => {
    if (filter === 'open') {
      return chats.filter((c) => c.status === 'pending' || c.status === 'negotiating');
    }
    if (filter === 'active') {
      return chats.filter((c) => c.status === 'accepted' || c.status === 'completed');
    }
    return chats;
  }, [chats, filter]);

  const activeThread = useMemo(() => {
    return (
      filteredChats.find((c) => c.id === selectedId) ??
      chats.find((c) => c.id === selectedId) ??
      filteredChats[0] ??
      chats[0] ??
      null
    );
  }, [filteredChats, chats, selectedId]);

  const [draftTotal, setDraftTotal] = useState<number>(activeThread?.currentOfferTotal ?? 100);
  const [draftHour, setDraftHour] = useState<number>(activeThread?.currentHour ?? 18);

  useEffect(() => {
    if (!activeThread) return;
    setDraftTotal(activeThread.currentOfferTotal);
    setDraftHour(activeThread.currentHour);
    if (activeThread.unread) {
      onMarkRead(activeThread.id);
    }
  }, [activeThread?.id, activeThread?.currentOfferTotal, activeThread?.currentHour]);

  const openCount = chats.filter((c) => c.status === 'pending' || c.status === 'negotiating').length;
  const activeOrdersCount = chats.filter((c) => c.status === 'accepted').length;

  const isNegotiable =
    activeThread && (activeThread.status === 'pending' || activeThread.status === 'negotiating');

  const activeItem = activeThread ? ITEMS[activeThread.itemId] : undefined;
  const inBackpackQty = activeThread ? state.backpack[activeThread.itemId] ?? 0 : 0;
  const activeOrderObj = activeThread?.orderId
    ? state.orders.find((o) => o.id === activeThread.orderId)
    : undefined;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:h-[64vh]">
      {/* Inbox List */}
      <div className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/70 lg:col-span-5 lg:overflow-hidden">
        <div className="border-b border-zinc-800 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-400" />
              Kunden-Nachrichten
            </h3>
            <span className="font-mono-num text-xs text-zinc-400">
              {openCount} offen · {activeOrdersCount} aktiv
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-950 p-1">
            {[
              { id: 'all' as const, label: `Alle (${chats.length})` },
              { id: 'open' as const, label: `Offen (${openCount})` },
              { id: 'active' as const, label: `Aufträge (${activeOrdersCount})` },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors ${
                  filter === btn.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[260px] flex-1 divide-y divide-zinc-800/80 overflow-y-auto lg:max-h-none">
          {filteredChats.length === 0 ? (
            <div className="p-5 text-center text-xs text-zinc-400">
              Keine Nachrichten in dieser Kategorie. Kunden melden sich regelmäßig auf deinem Handy.
            </div>
          ) : (
            filteredChats.map((thread) => {
              const isSelected = activeThread?.id === thread.id;
              const statusMeta = getStatusMeta(thread.status);
              const item = ITEMS[thread.itemId];
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedId(thread.id)}
                  className={`flex min-h-[68px] w-full items-start gap-3 px-3.5 py-3 text-left transition-colors ${
                    isSelected ? 'bg-zinc-800/90' : 'hover:bg-zinc-800/40'
                  }`}
                >
                  <NpcAvatar
                    npcId={thread.npcId}
                    name={thread.npcName}
                    shirtColor={thread.shirtColor}
                    hairColor={thread.hairColor}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-white">
                        {thread.npcName}
                      </span>
                      <span className={`shrink-0 text-[11px] font-semibold ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-300">
                      <span className="font-mono-num font-semibold text-emerald-400">
                        {thread.quantity}×
                      </span>{' '}
                      {item?.name ?? thread.itemId} ·{' '}
                      <span className="font-mono-num font-bold text-amber-300">
                        ${thread.currentOfferTotal}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="truncate">
                        {DISTRICTS[thread.district].name} · {formatGameHour(thread.currentHour)} Uhr
                      </span>
                      {thread.unread && (
                        <span className="ml-2 shrink-0 text-[11px] font-bold text-emerald-400">
                          ● Neu
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat & Negotiation Detail Pane */}
      <div className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/70 lg:col-span-7 lg:overflow-hidden">
        {!activeThread ? (
          <div className="flex flex-1 items-center justify-center p-8 text-xs text-zinc-400">
            Wähle eine Kunden-Nachricht aus, um zu antworten und zu verhandeln.
          </div>
        ) : (
          <>
            {/* Customer Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <NpcAvatar
                  npcId={activeThread.npcId}
                  name={activeThread.npcName}
                  shirtColor={activeThread.shirtColor}
                  hairColor={activeThread.hairColor}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{activeThread.npcName}</span>
                    <span className="text-xs text-zinc-400">
                      · {activeThread.npcRole} · {DISTRICTS[activeThread.district].name}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {getPersonalityLabel(activeThread.personality)} ·{' '}
                    <span className="text-zinc-300">{activeThread.negotiationHint}</span>
                  </div>
                </div>
              </div>

              <div className="text-right font-mono-num">
                <div className={`text-xs font-bold ${getStatusMeta(activeThread.status).colorClass}`}>
                  {getStatusMeta(activeThread.status).label}
                </div>
                <div className="text-[11px] text-zinc-400">
                  Treue {state.npcLoyalty[activeThread.npcId] ?? 30}%
                </div>
              </div>
            </div>

            {/* Order Key Metrics Strip */}
            <div className="grid grid-cols-2 gap-3 border-b border-zinc-800 bg-zinc-950/60 px-4 py-2.5 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-zinc-400">Gewünschte Sorte</div>
                <div className="truncate font-semibold text-white">
                  {activeItem?.name ?? activeThread.itemId}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Menge (Rucksack)</div>
                <div className="font-mono-num font-bold text-emerald-400">
                  {activeThread.quantity} Stk.{' '}
                  <span className={inBackpackQty >= activeThread.quantity ? 'text-zinc-400' : 'text-amber-400'}>
                    ({inBackpackQty} da)
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Aktuelles Gebot</div>
                <div className="font-mono-num font-bold text-amber-300">
                  ${activeThread.currentOfferTotal}{' '}
                  <span className="text-[11px] font-normal text-zinc-400">
                    (${Math.round((activeThread.currentOfferTotal / activeThread.quantity) * 10) / 10}/Stk.)
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Lieferuhrzeit</div>
                <div className="font-mono-num font-bold text-sky-300">
                  {formatGameHour(activeThread.currentHour)} Uhr
                </div>
              </div>
            </div>

            {/* Message Thread */}
            <div className="max-h-[240px] flex-1 space-y-2.5 overflow-y-auto p-4 lg:max-h-none">
              {activeThread.messages.map((msg) => {
                if (msg.sender === 'system') {
                  return (
                    <div
                      key={msg.id}
                      className="py-1 text-center text-[11px] font-medium text-emerald-300"
                    >
                      {msg.text}
                    </div>
                  );
                }
                const isPlayer = msg.sender === 'player';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isPlayer ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isPlayer
                          ? 'bg-emerald-700/80 text-white'
                          : 'border border-zinc-800 bg-zinc-950 text-zinc-100'
                      }`}
                    >
                      <p>{msg.text}</p>
                      {(msg.proposedTotal !== undefined || msg.proposedHour !== undefined) && (
                        <div className="font-mono-num mt-1.5 text-[11px] text-zinc-300/90">
                          {msg.proposedTotal !== undefined && `Gebot: $${msg.proposedTotal}`}
                          {msg.proposedTotal !== undefined && msg.proposedHour !== undefined && ' · '}
                          {msg.proposedHour !== undefined &&
                            `Zeit: ${formatGameHour(msg.proposedHour)} Uhr`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Action / Negotiation Footer */}
            <div className="border-t border-zinc-800 bg-zinc-950/80 p-3.5">
              {isNegotiable ? (
                <div className="space-y-3">
                  {/* Price & Time Proposal Controls */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Dein Preisvorschlag ($)</span>
                        <span className="font-mono-num text-zinc-300">
                          Kunde bietet ${activeThread.currentOfferTotal}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftTotal((p) => Math.max(1, Math.round(p * 0.9)))
                          }
                          className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                        >
                          -10%
                        </button>
                        <input
                          type="number"
                          min={1}
                          step={5}
                          value={draftTotal}
                          onChange={(e) =>
                            setDraftTotal(Math.max(1, Math.round(Number(e.target.value) || 1)))
                          }
                          className="font-mono-num min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm font-bold text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftTotal((p) => Math.max(p + 1, Math.round(p * 1.12)))
                          }
                          className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-semibold text-emerald-300 hover:bg-zinc-800"
                        >
                          +12%
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Lieferuhrzeit vorschlagen</span>
                        <span className="font-mono-num text-zinc-300">
                          Wunsch: {formatGameHour(activeThread.desiredHour)} Uhr
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-4 w-4 shrink-0 text-sky-400" />
                        <select
                          value={String(Math.round(draftHour * 4) / 4)}
                          onChange={(e) => setDraftHour(Number(e.target.value))}
                          className="font-mono-num min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-white"
                        >
                          {QUARTER_HOURS.map((h) => (
                            <option key={h} value={String(h)}>
                              {formatGameHour(h)} Uhr
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Primary Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondChat(activeThread.id, 'accept')}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-4 w-4" />
                      Annehmen (${activeThread.currentOfferTotal})
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onRespondChat(activeThread.id, 'counter', draftTotal, draftHour)
                      }
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-500"
                    >
                      <Send className="h-4 w-4" />
                      {draftTotal < activeThread.currentOfferTotal
                        ? `Günstiger ($${draftTotal})`
                        : `Verhandeln ($${draftTotal})`}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRespondChat(activeThread.id, 'decline')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-300 hover:bg-red-950/70 hover:text-red-300"
                    >
                      <ThumbsDown className="h-4 w-4" />
                      Ablehnen
                    </button>
                  </div>
                </div>
              ) : activeThread.status === 'accepted' ? (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-sky-300">
                      Auftrag aktiv · Liefere {activeThread.quantity}×{' '}
                      {activeItem?.name ?? activeThread.itemId} an {activeThread.npcName}
                    </div>
                    <div className="font-mono-num mt-0.5 text-zinc-400">
                      Vereinbart: ${activeThread.currentOfferTotal} bis{' '}
                      {formatGameHour(activeThread.currentHour)} Uhr
                      {activeOrderObj
                        ? ` · Treffpunkt (${Math.round(activeOrderObj.pickupX)}, ${Math.round(activeOrderObj.pickupZ)})`
                        : ''}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenOrdersOrMap('orders')}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                      Zu Aufträgen
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOrdersOrMap('map')}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      <MapPin className="h-4 w-4" />
                      Treffpunkt auf Karte
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-zinc-400">
                  Dieser Chat ist abgeschlossen ({getStatusMeta(activeThread.status).label}). Neue
                  Bestellungen treffen laufend ein.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
