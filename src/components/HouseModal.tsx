import React, { useMemo, useState } from 'react';
import {
  Building2,
  Car,
  Check,
  DoorOpen,
  Eye,
  Home,
  Layers,
  Lock,
  Maximize2,
  ShieldCheck,
  Trees,
  Users,
  X,
} from 'lucide-react';
import { DISTRICTS } from '../game/gameData';
import { getDistrictNoInfluenceMessage, isDistrictBusinessUnlocked } from '../game/gameLogic';
import { HOUSE_BY_ID } from '../game/housesData';
import type { WorldHouseInstance, WorldMemberSummary } from '../game/multiplayerTypes';
import type { GameState } from '../game/types';
import { HousePreviewCanvas } from './HousePreviewCanvas';

interface HouseModalProps {
  houseId: string;
  gameState: GameState;
  isMultiplayer: boolean;
  currentUserId?: string;
  worldMembers: WorldMemberSummary[];
  worldHouses: WorldHouseInstance[];
  onClose: () => void;
  onBuyHouse: (houseId: string) => void;
  onEnterOwnHouse: (houseId: string, previewOnly?: boolean) => void;
  onVisitPlayerHouse: (houseId: string, ownerUserId: string, ownerName: string) => void;
  onSetVisitPermission: (
    houseId: string,
    allowedVisitors: string[],
    isPublicToWorld: boolean
  ) => void;
}

export const HouseModal: React.FC<HouseModalProps> = ({
  houseId,
  gameState,
  isMultiplayer,
  currentUserId,
  worldMembers,
  worldHouses,
  onClose,
  onBuyHouse,
  onEnterOwnHouse,
  onVisitPlayerHouse,
  onSetVisitPermission,
}) => {
  const house = HOUSE_BY_ID[houseId];
  const [previewMode, setPreviewMode] = useState<'exterior' | 'interior'>('exterior');
  const [showPerms, setShowPerms] = useState(false);

  const ownState = gameState.houses?.[houseId];
  const isStarter = Boolean(house?.isStarterHouse);
  const isOwned = isStarter || Boolean(ownState?.owned);
  const districtInfo = house ? DISTRICTS[house.district] : null;
  const districtUnlocked = house ? isDistrictBusinessUnlocked(gameState, house.district) : false;

  const totalFunds = gameState.bank + gameState.cash;
  const hasFunds = house ? totalFunds >= house.price : false;
  const meetsLevel = house ? gameState.level >= house.minLevel : false;
  const canBuy = Boolean(house && !isStarter && !isOwned && districtUnlocked && hasFunds && meetsLevel);

  const status: 'owned' | 'available' | 'locked' = isOwned
    ? 'owned'
    : districtUnlocked
      ? 'available'
      : 'locked';

  const otherOwnersAtHouse = useMemo(() => {
    if (!isMultiplayer) return [];
    return worldHouses.filter(
      (wh) => wh.houseId === houseId && (!currentUserId || wh.ownerUserId !== currentUserId)
    );
  }, [isMultiplayer, worldHouses, houseId, currentUserId]);

  const otherMembers = useMemo(
    () => worldMembers.filter((m) => !currentUserId || m.userId !== currentUserId),
    [worldMembers, currentUserId]
  );

  if (!house || !districtInfo) return null;

  const allowedVisitors = ownState?.allowedVisitors ?? [];
  const isPublicToWorld = Boolean(ownState?.isPublicToWorld);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-700/80 bg-[#0d121d] text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900"
              style={{ color: house.accentColor }}
            >
              <Home className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold tracking-tight text-white">
                  {house.name}
                </h2>
                <span
                  className="rounded border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap"
                  style={{
                    borderColor: `${districtInfo.color}66`,
                    color: districtInfo.color,
                    backgroundColor: 'rgba(15,23,42,0.85)',
                  }}
                >
                  {districtInfo.name} · Klasse {house.tier}/8
                </span>
              </div>
              <p className="truncate text-xs text-zinc-400">{house.categoryLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-6 lg:grid-cols-12">
          {/* Left: 3D Exterior / Interior Preview */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewMode('exterior')}
                  className={`min-h-[40px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                    previewMode === 'exterior'
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4" />
                    Außenansicht 3D
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('interior')}
                  className={`min-h-[40px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                    previewMode === 'interior'
                      ? 'border-cyan-500 bg-cyan-500/20 text-cyan-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-4 w-4" />
                    Innenraum ansehen
                  </span>
                </button>
              </div>
              <span className="hidden text-[11px] text-zinc-400 sm:inline">
                Ziehen zum Drehen · Scrollen zum Zoomen
              </span>
            </div>

            <div className="h-64 w-full sm:h-80 lg:h-[340px]">
              <HousePreviewCanvas
                house={house}
                viewMode={previewMode}
                status={status}
                furniture={ownState?.furniture ?? []}
              />
            </div>

            {/* Features & Rooms list */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/75 p-3">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Ausstattung & Räume ({house.rooms.length} Räume)
              </div>
              <p className="mb-2.5 text-xs leading-relaxed text-zinc-300">{house.description}</p>
              <div className="flex flex-wrap gap-1.5">
                {house.features.map((feat) => (
                  <span
                    key={feat}
                    className="rounded border border-zinc-700/80 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-200"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Specs, Financial Check, Actions & Multiplayer Visits */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            {/* Price & Status Banner */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    {isStarter ? 'Start-Haus' : isOwned ? 'Eigentum' : 'Kaufpreis'}
                  </div>
                  <div
                    className={`mt-0.5 text-2xl font-extrabold tabular-nums ${
                      isOwned ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {isStarter
                      ? 'Kostenlos · Dein Zuhause'
                      : isOwned
                        ? 'Im Besitz'
                        : `$${house.price.toLocaleString('de-DE')}`}
                  </div>
                </div>
                <div
                  className={`rounded border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                    isOwned
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : districtUnlocked
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-zinc-600 bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {isOwned
                    ? 'Dein Haus'
                    : districtUnlocked
                      ? 'Kaufbar'
                      : 'Gebietsquest nötig'}
                </div>
              </div>

              {/* Financial & Requirement Checks */}
              {!isOwned && (
                <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Dein Guthaben (Bank + Bar):</span>
                    <span
                      className={`font-bold tabular-nums ${
                        hasFunds ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      ${totalFunds.toLocaleString('de-DE')}{' '}
                      {hasFunds ? '· Genug Geld' : `· Fehlen $${(house.price - totalFunds).toLocaleString('de-DE')}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Benötigtes Level:</span>
                    <span className={meetsLevel ? 'font-semibold text-emerald-400' : 'font-semibold text-red-400'}>
                      Level {house.minLevel} (Du: Lv. {gameState.level})
                    </span>
                  </div>
                  {!districtUnlocked && (
                    <div className="mt-2 flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>{getDistrictNoInfluenceMessage(house.district)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Architectural Specs Grid */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/75 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Maximize2 className="h-3.5 w-3.5 text-cyan-400" />
                  Grundstücksgröße
                </div>
                <div className="mt-1 text-base font-bold tabular-nums text-white">
                  {house.lotSizeSqm.toLocaleString('de-DE')} m²
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/75 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Home className="h-3.5 w-3.5 text-emerald-400" />
                  Wohnfläche
                </div>
                <div className="mt-1 text-base font-bold tabular-nums text-white">
                  {house.livingAreaSqm.toLocaleString('de-DE')} m²
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/75 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <DoorOpen className="h-3.5 w-3.5 text-amber-400" />
                  Zimmeranzahl
                </div>
                <div className="mt-1 text-base font-bold tabular-nums text-white">
                  {house.roomCount} {house.roomCount === 1 ? 'Raum' : 'Räume'}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/75 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Layers className="h-3.5 w-3.5 text-purple-400" />
                  Etagen & Limit
                </div>
                <div className="mt-1 text-base font-bold tabular-nums text-white">
                  {house.floors} {house.floors === 1 ? 'Etage' : 'Etagen'} · {house.maxFurniture} Möbel
                </div>
              </div>
            </div>

            {/* Extras indicators */}
            <div className="flex flex-wrap gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 ${
                  house.hasGarage
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                }`}
              >
                <Car className="h-3.5 w-3.5" />
                Garage: {house.hasGarage ? 'Ja' : 'Nein'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 ${
                  house.hasGarden
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                }`}
              >
                <Trees className="h-3.5 w-3.5" />
                Garten: {house.hasGarden ? 'Ja' : 'Nein'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 ${
                  house.hasTerrace
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                }`}
              >
                Terrasse: {house.hasTerrace ? 'Ja' : 'Nein'}
              </span>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-col gap-2">
              {isOwned ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEnterOwnHouse(house.id, false)}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500"
                  >
                    <DoorOpen className="h-4 w-4" />
                    Mein Haus betreten & einrichten
                  </button>
                  {isMultiplayer && (
                    <button
                      type="button"
                      onClick={() => setShowPerms((v) => !v)}
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                    >
                      <ShieldCheck className="h-4 w-4 text-cyan-400" />
                      Besuchsrechte verwalten ({isPublicToWorld ? 'Öffentlich' : `${allowedVisitors.length} Gäste`})
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onBuyHouse(house.id)}
                    className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                      canBuy
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                        : 'cursor-not-allowed border border-zinc-700 bg-zinc-800/80 text-zinc-400'
                    }`}
                  >
                    <Home className="h-4 w-4" />
                    {canBuy
                      ? `Haus kaufen ($${house.price.toLocaleString('de-DE')})`
                      : !districtUnlocked
                        ? 'Erst nach Gebietsquest kaufbar'
                        : !meetsLevel
                          ? `Level ${house.minLevel} erforderlich`
                          : 'Nicht genug Geld'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterOwnHouse(house.id, true)}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                  >
                    <Eye className="h-4 w-4" />
                    Innenraum ansehen (Begehbare Besichtigung)
                  </button>
                </>
              )}
            </div>

            {/* Owner Visitor Permission Manager */}
            {isOwned && isMultiplayer && showPerms && (
              <div className="rounded-lg border border-zinc-700 bg-zinc-900/95 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Besuchsrechte (Multiplayer)</span>
                  <button
                    type="button"
                    onClick={() => onSetVisitPermission(house.id, allowedVisitors, !isPublicToWorld)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition ${
                      isPublicToWorld
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {isPublicToWorld ? 'Für ganze Welt offen' : 'Privat (Nur eingeladen)'}
                  </button>
                </div>
                {otherMembers.length === 0 ? (
                  <p className="text-[11px] text-zinc-400">
                    Noch keine weiteren Mitspieler in dieser Welt.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {otherMembers.map((member) => {
                      const allowed = allowedVisitors.includes(member.userId);
                      return (
                        <button
                          key={member.userId}
                          type="button"
                          onClick={() => {
                            const nextList = allowed
                              ? allowedVisitors.filter((id) => id !== member.userId)
                              : [...allowedVisitors, member.userId];
                            onSetVisitPermission(house.id, nextList, isPublicToWorld);
                          }}
                          className={`flex min-h-[38px] w-full items-center justify-between rounded border px-2.5 py-1.5 text-xs transition ${
                            allowed
                              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
                          }`}
                        >
                          <span className="truncate font-medium">{member.displayName}</span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                            {allowed ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                Zutritt erlaubt
                              </>
                            ) : (
                              'Zutritt verwehrt'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Multiplayer: Visit Other Players' Furnished Houses */}
            {isMultiplayer && otherOwnersAtHouse.length > 0 && (
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-200">
                  <Users className="h-4 w-4 text-cyan-400" />
                  Häuser anderer Spieler hier ({otherOwnersAtHouse.length})
                </div>
                <div className="space-y-1.5">
                  {otherOwnersAtHouse.map((wh) => {
                    const permitted =
                      wh.isPublicToWorld ||
                      (currentUserId ? wh.allowedVisitors.includes(currentUserId) : false);
                    return (
                      <div
                        key={wh.ownerUserId}
                        className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">{wh.ownerName}</div>
                          <div className="text-[11px] text-zinc-400">
                            {wh.furniture.length} Möbel platziert ·{' '}
                            {permitted ? 'Zutritt gewährt' : 'Keine Einladung'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!permitted}
                          onClick={() => onVisitPlayerHouse(house.id, wh.ownerUserId, wh.ownerName)}
                          className={`min-h-[36px] shrink-0 rounded px-3 py-1.5 text-xs font-bold transition ${
                            permitted
                              ? 'bg-cyan-600 text-white hover:bg-cyan-500'
                              : 'cursor-not-allowed bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          {permitted ? 'Besuchen' : 'Privat'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
