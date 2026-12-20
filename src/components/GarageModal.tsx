import React, { useMemo, useState } from 'react';
import {
  Archive,
  Car,
  DollarSign,
  KeyRound,
  Paintbrush,
  Play,
  Shield,
  Store,
  Trash2,
  UserPlus,
  Warehouse,
  X,
} from 'lucide-react';
import {
  KEY_DURATION_OPTIONS,
  VEHICLE_CATALOG_BY_ID,
  calculateResalePrice,
  type OwnedVehicleRecord,
} from '../game/vehiclesData';
import type { WorldMemberSummary } from '../game/multiplayerTypes';
import { VehiclePreviewCanvas, VehicleSilhouetteBadge } from './VehiclePreviewCanvas';

interface GarageModalProps {
  vehicles: OwnedVehicleRecord[];
  isMultiplayer: boolean;
  myUserId?: string;
  worldMembers?: WorldMemberSummary[];
  onClose: () => void;
  onOpenDealership: () => void;
  onSpawnVehicle: (vehicleId: string) => void;
  onStoreVehicle: (vehicleId: string) => void;
  onPaintVehicle: (vehicleId: string, color: string) => void;
  onSellVehicle: (vehicleId: string) => void;
  onGrantKey: (vehicleId: string, granteeUserId: string, durationMs: number | null) => void;
  onRevokeKey: (vehicleId: string, granteeUserId: string) => void;
}

function formatExpiry(expiresAt: number | null): string {
  if (expiresAt === null) return 'Dauerhaft';
  const diffMin = Math.max(0, Math.round((expiresAt - Date.now()) / 60000));
  if (diffMin >= 60) {
    const hrs = Math.round(diffMin / 60);
    return `noch ${hrs} Std.`;
  }
  return `noch ${diffMin} Min.`;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  vehicles,
  isMultiplayer,
  myUserId,
  worldMembers = [],
  onClose,
  onOpenDealership,
  onSpawnVehicle,
  onStoreVehicle,
  onPaintVehicle,
  onSellVehicle,
  onGrantKey,
  onRevokeKey,
}) => {
  const [selectedId, setSelectedId] = useState<string>(vehicles[0]?.id ?? '');
  const [confirmSell, setConfirmSell] = useState(false);
  const [granteeId, setGranteeId] = useState<string>('');
  const [durationId, setDurationId] = useState<string>('1h');

  const selected = useMemo(
    () => vehicles.find((v) => v.id === selectedId) ?? vehicles[0] ?? null,
    [vehicles, selectedId]
  );

  const catalog = selected ? VEHICLE_CATALOG_BY_ID[selected.catalogId] : null;
  const resalePrice = selected ? calculateResalePrice(selected.catalogId, selected.condition) : 0;
  const otherMembers = useMemo(
    () => worldMembers.filter((m) => m.userId !== myUserId),
    [worldMembers, myUserId]
  );

  const handleGrant = () => {
    if (!selected || !granteeId) return;
    const durOpt = KEY_DURATION_OPTIONS.find((d) => d.id === durationId) ?? KEY_DURATION_OPTIONS[1];
    onGrantKey(selected.id, granteeId, durOpt.durationMs);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-950 bg-[#0f172a] text-zinc-100 shadow-[0_12px_0_rgba(9,9,11,0.9)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-950 bg-[#1e293b] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-zinc-950 bg-amber-400 text-zinc-950 shadow-[0_3px_0_#09090b]">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                Meine Garage & Fahrzeugschlüssel
              </h2>
              <p className="text-[11px] text-zinc-300">
                {vehicles.length} gekaufte{vehicles.length === 1 ? 's Fahrzeug' : ' Fahrzeuge'} · Besitzer-Zugang gesichert
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenDealership}
              className="flex items-center gap-1.5 rounded-lg border-2 border-zinc-950 bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-zinc-950 shadow-[0_2px_0_#09090b] hover:bg-sky-300"
            >
              <Store className="h-3.5 w-3.5" />
              <span>Autohaus</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Garage schließen"
              className="rounded-lg border-2 border-zinc-950 bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Empty State */}
        {vehicles.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-zinc-950 bg-zinc-900 text-sky-400">
              <Car className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-extrabold text-white">Noch keine Fahrzeuge in deiner Garage</h3>
            <p className="max-w-md text-xs text-zinc-400">
              Du kannst nur eigene oder freigegebene Fahrzeuge fahren. Besuche das Apex Autohaus in Downtown, um dein erstes Auto zu kaufen!
            </p>
            <button
              type="button"
              onClick={onOpenDealership}
              className="mt-2 flex items-center gap-2 rounded-xl border-2 border-zinc-950 bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-zinc-950 shadow-[0_4px_0_#09090b] hover:bg-emerald-300"
            >
              <Store className="h-4 w-4" />
              Autohaus öffnen
            </button>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
            {/* Owned Vehicles List */}
            <div className="space-y-2 lg:col-span-5">
              {vehicles.map((v) => {
                const active = selected?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(v.id);
                      setConfirmSell(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl border-2 p-2.5 text-left transition ${
                      active
                        ? 'border-amber-400 bg-sky-950/60 shadow-[0_3px_0_#09090b]'
                        : 'border-zinc-950 bg-zinc-900 hover:border-sky-500/60'
                    }`}
                  >
                    <div className="w-24 shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-1 py-1">
                      <VehicleSilhouetteBadge model={v.model} color={v.color} className="h-10 w-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold text-white">{v.name}</span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            v.isSpawned
                              ? 'border-emerald-500/60 bg-emerald-950 text-emerald-300'
                              : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {v.isSpawned ? 'Draußen' : 'Eingelagert'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono-num text-[10px] text-zinc-400">
                        <span>{v.plate}</span>
                        <span>·</span>
                        <span>{Math.round(v.condition)}% Zustand</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] text-amber-300">
                        <KeyRound className="h-3 w-3" />
                        <span className="font-mono-num">{v.keyCode}</span>
                        {v.permissions.length > 0 && (
                          <span className="text-sky-300">· {v.permissions.length} geteilt</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Vehicle Management Panel */}
            {selected && (
              <div className="flex flex-col gap-3 lg:col-span-7">
                <VehiclePreviewCanvas
                  model={selected.model}
                  color={selected.color}
                  plateText={selected.plate}
                  className="h-48 w-full sm:h-52"
                />

                <div className="rounded-xl border-2 border-zinc-950 bg-zinc-900 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-white">{selected.name}</h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-300">
                        <span className="flex items-center gap-1">
                          <Shield className="h-3 w-3 text-emerald-400" />
                          Besitzer: <strong className="text-white">{selected.ownerName}</strong>
                        </span>
                        <span>·</span>
                        <span className="font-mono-num text-amber-300">{selected.plate}</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 font-mono-num text-[11px] text-sky-300">
                      Schlüssel: {selected.keyCode}
                    </div>
                  </div>

                  {/* Condition Bar */}
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold">
                      <span className="text-zinc-300">Fahrzeugzustand</span>
                      <span className="font-mono-num text-emerald-300">
                        {Math.round(selected.condition)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full border border-zinc-950 bg-zinc-950">
                      <div
                        className={`h-full transition-all ${
                          selected.condition > 65
                            ? 'bg-emerald-400'
                            : selected.condition > 35
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(4, Math.min(100, selected.condition))}%` }}
                      />
                    </div>
                  </div>

                  {/* Spawn / Store / Sell Actions */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSpawnVehicle(selected.id)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-950 bg-emerald-400 py-2.5 text-xs font-extrabold text-zinc-950 shadow-[0_3px_0_#09090b] hover:bg-emerald-300"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {selected.isSpawned ? 'Neu bereitstellen' : 'Spawnen'}
                    </button>
                    <button
                      type="button"
                      disabled={!selected.isSpawned}
                      onClick={() => onStoreVehicle(selected.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-950 py-2.5 text-xs font-extrabold shadow-[0_3px_0_#09090b] ${
                        selected.isSpawned
                          ? 'bg-sky-400 text-zinc-950 hover:bg-sky-300'
                          : 'cursor-not-allowed bg-zinc-700 text-zinc-400'
                      }`}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Einlagern
                    </button>
                  </div>

                  {/* Repaint Swatches */}
                  {catalog && (
                    <div className="mt-3.5 border-t border-zinc-800 pt-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
                        <Paintbrush className="h-3.5 w-3.5 text-sky-400" />
                        Umlackieren
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {catalog.paintOptions.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onPaintVehicle(selected.id, p.hex)}
                            title={p.name}
                            className={`h-7 w-7 rounded-lg border-2 transition ${
                              selected.color.toLowerCase() === p.hex.toLowerCase()
                                ? 'scale-110 border-amber-400'
                                : 'border-zinc-950 opacity-85 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: p.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Key Permissions Section */}
                  <div className="mt-3.5 border-t border-zinc-800 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                      Schlüssel & Fahrberechtigungen
                    </div>

                    {isMultiplayer ? (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={granteeId}
                            onChange={(e) => setGranteeId(e.target.value)}
                            className="min-w-[140px] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="">Spieler wählen...</option>
                            {otherMembers.map((m) => (
                              <option key={m.userId} value={m.userId}>
                                {m.displayName} {m.online ? '(online)' : ''}
                              </option>
                            ))}
                          </select>
                          <select
                            value={durationId}
                            onChange={(e) => setDurationId(e.target.value)}
                            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                          >
                            {KEY_DURATION_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!granteeId}
                            onClick={handleGrant}
                            className={`flex items-center gap-1 rounded-lg border-2 border-zinc-950 px-3 py-1.5 text-xs font-extrabold ${
                              granteeId
                                ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                                : 'cursor-not-allowed bg-zinc-700 text-zinc-400'
                            }`}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Freigeben
                          </button>
                        </div>

                        {selected.permissions.length > 0 ? (
                          <div className="mt-2 space-y-1.5">
                            {selected.permissions.map((perm) => (
                              <div
                                key={perm.id}
                                className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                              >
                                <div>
                                  <span className="font-bold text-white">{perm.granteeName}</span>
                                  <span className="ml-2 text-[10px] text-amber-300">
                                    {formatExpiry(perm.expiresAt)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onRevokeKey(selected.id, perm.granteeUserId)}
                                  className="rounded bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-500"
                                >
                                  Widerrufen
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1.5 text-[11px] text-zinc-500">
                            Niemand sonst hat aktuell einen Schlüssel für dieses Fahrzeug.
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] text-zinc-400">
                        Im Solo-Modus gehört dieses Fahrzeug ausschließlich dir. Im Multiplayer kannst du hier zeitlich begrenzte Schlüssel an Mitspieler vergeben.
                      </div>
                    )}
                  </div>

                  {/* Sell Vehicle Section */}
                  <div className="mt-3.5 border-t border-zinc-800 pt-3">
                    {!confirmSell ? (
                      <button
                        type="button"
                        onClick={() => setConfirmSell(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/35 py-2 text-xs font-bold text-rose-300 hover:bg-rose-950/65"
                      >
                        <DollarSign className="h-3.5 w-3.5" />
                        Fahrzeug verkaufen (+${resalePrice.toLocaleString('de-DE')})
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmSell(false)}
                          className="flex-1 rounded-lg bg-zinc-700 py-2 text-xs font-bold text-white"
                        >
                          Behalten
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmSell(false);
                            onSellVehicle(selected.id);
                          }}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-rose-600 py-2 text-xs font-extrabold text-white hover:bg-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Endgültig verkaufen
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
