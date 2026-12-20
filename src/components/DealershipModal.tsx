import React, { useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Gauge,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Wallet,
  Warehouse,
  X,
  Zap,
} from 'lucide-react';
import { DEALERSHIP_CONFIG, VEHICLE_CATALOG } from '../game/vehiclesData';
import { VehiclePreviewCanvas, VehicleSilhouetteBadge } from './VehiclePreviewCanvas';

interface DealershipModalProps {
  bank: number;
  cash: number;
  ownedCount: number;
  onClose: () => void;
  onOpenGarage: () => void;
  onBuyVehicle: (catalogId: string, color: string, requestId: string) => void;
}

export const DealershipModal: React.FC<DealershipModalProps> = ({
  bank,
  cash,
  ownedCount,
  onClose,
  onOpenGarage,
  onBuyVehicle,
}) => {
  const [selectedId, setSelectedId] = useState<string>(VEHICLE_CATALOG[0].id);
  const [selectedColor, setSelectedColor] = useState<string>(VEHICLE_CATALOG[0].defaultColor);
  const [confirming, setConfirming] = useState(false);
  const [justBoughtName, setJustBoughtName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const totalFunds = bank + cash;
  const selected = useMemo(
    () => VEHICLE_CATALOG.find((v) => v.id === selectedId) ?? VEHICLE_CATALOG[0],
    [selectedId]
  );
  const canAfford = totalFunds >= selected.price;

  const handleSelectCar = (id: string) => {
    const car = VEHICLE_CATALOG.find((v) => v.id === id);
    if (!car) return;
    setSelectedId(car.id);
    setSelectedColor(car.defaultColor);
    setConfirming(false);
    setJustBoughtName(null);
  };

  const handleConfirmPurchase = () => {
    if (!canAfford || busy) return;
    setBusy(true);
    const requestId = `buy_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    onBuyVehicle(selected.id, selectedColor, requestId);
    setConfirming(false);
    setJustBoughtName(selected.name);
    window.setTimeout(() => setBusy(false), 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-950 bg-[#0f172a] text-zinc-100 shadow-[0_12px_0_rgba(9,9,11,0.9)]">
        {/* Top Comic Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-950 bg-[#1e293b] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-zinc-950 bg-sky-500 text-zinc-950 shadow-[0_3px_0_#09090b]">
              <Car className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white sm:text-xl">
                {DEALERSHIP_CONFIG.name}
              </h2>
              <p className="text-[11px] text-sky-300">
                Verkäufer: {DEALERSHIP_CONFIG.salespersonName} · Showroom-Fahrzeuge nur zur Ansicht
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border-2 border-zinc-950 bg-zinc-950 px-3 py-1.5 text-xs">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono-num font-bold text-emerald-300">
                ${totalFunds.toLocaleString('de-DE')}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex items-center gap-1.5 rounded-lg border-2 border-zinc-950 bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-zinc-950 shadow-[0_2px_0_#09090b] transition hover:bg-amber-300"
            >
              <Warehouse className="h-3.5 w-3.5" />
              <span>Garage ({ownedCount})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Autohaus schließen"
              className="rounded-lg border-2 border-zinc-950 bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          {/* Left: 8-Vehicle Catalog Grid */}
          <div className="grid grid-cols-2 gap-2.5 self-start sm:grid-cols-2 lg:col-span-6">
            {VEHICLE_CATALOG.map((car) => {
              const active = car.id === selected.id;
              const affordable = totalFunds >= car.price;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => handleSelectCar(car.id)}
                  className={`flex flex-col rounded-xl border-2 p-2.5 text-left transition ${
                    active
                      ? 'border-amber-400 bg-sky-950/65 shadow-[0_4px_0_#09090b]'
                      : 'border-zinc-950 bg-zinc-900/90 hover:border-sky-500/70 hover:bg-zinc-800/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      {car.category}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-zinc-400">
                      {car.displayTopSpeedKmh} km/h
                    </span>
                  </div>
                  <VehicleSilhouetteBadge
                    model={car.model}
                    color={active ? selectedColor : car.defaultColor}
                    className="my-1.5 h-12 w-full"
                  />
                  <div className="truncate text-xs font-extrabold text-white">{car.name}</div>
                  <div
                    className={`font-mono-num mt-0.5 text-xs font-bold ${
                      affordable ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    ${car.price.toLocaleString('de-DE')}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Live 3D Showcase & Purchase Flow */}
          <div className="flex flex-col gap-3 lg:col-span-6">
            <div className="relative">
              <VehiclePreviewCanvas
                model={selected.model}
                color={selectedColor}
                plateText="APEX"
                className="h-52 w-full sm:h-60"
              />
              <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-zinc-950 bg-zinc-950/85 px-2.5 py-1 text-[11px] font-extrabold text-amber-300">
                {selected.category}
              </div>
              <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-zinc-950 bg-zinc-950/85 px-2.5 py-1 font-mono-num text-sm font-extrabold text-emerald-300">
                ${selected.price.toLocaleString('de-DE')}
              </div>
            </div>

            <div className="rounded-xl border-2 border-zinc-950 bg-zinc-900 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-white sm:text-lg">{selected.name}</h3>
                  <p className="mt-0.5 text-xs text-zinc-300">{selected.description}</p>
                </div>
                <div className="shrink-0 rounded-lg border border-sky-500/40 bg-sky-950/50 px-2 py-1 text-center">
                  <div className="text-[9px] font-bold uppercase text-sky-300">Top</div>
                  <div className="font-mono-num text-xs font-extrabold text-white">
                    {selected.displayTopSpeedKmh}
                  </div>
                </div>
              </div>

              {/* Performance Bars */}
              <div className="mt-3 space-y-2 text-[11px]">
                <div>
                  <div className="mb-0.5 flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1 text-zinc-300">
                      <Gauge className="h-3 w-3 text-sky-400" /> Höchstgeschwindigkeit
                    </span>
                    <span className="font-mono-num text-white">{selected.displayTopSpeedKmh} km/h</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full border border-zinc-950 bg-zinc-950">
                    <div
                      className="h-full bg-sky-400 transition-all duration-300"
                      style={{ width: `${selected.statsRating.speed}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1 text-zinc-300">
                      <Zap className="h-3 w-3 text-amber-400" /> Beschleunigung
                    </span>
                    <span className="font-mono-num text-white">{selected.statsRating.accel}/100</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full border border-zinc-950 bg-zinc-950">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${selected.statsRating.accel}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1 text-zinc-300">
                      <Sparkles className="h-3 w-3 text-emerald-400" /> Handling
                    </span>
                    <span className="font-mono-num text-white">{selected.statsRating.handling}/100</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full border border-zinc-950 bg-zinc-950">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${selected.statsRating.handling}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Paint Color Options */}
              <div className="mt-3.5">
                <div className="mb-1.5 text-[11px] font-bold text-zinc-300">
                  Lackierung wählen:{' '}
                  <span className="text-white">
                    {selected.paintOptions.find((p) => p.hex === selectedColor)?.name ?? 'Standard'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.paintOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedColor(opt.hex)}
                      title={opt.name}
                      className={`h-8 w-8 rounded-lg border-2 transition ${
                        selectedColor === opt.hex
                          ? 'scale-110 border-amber-400 shadow-[0_0_0_2px_#09090b]'
                          : 'border-zinc-950 opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: opt.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Key & Ownership Note */}
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/35 px-3 py-2 text-[11px] text-emerald-200">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  Inklusive persönlichem Fahrzeugschlüssel. Nur du kannst dieses Auto starten oder Schlüssel teilen.
                </span>
              </div>

              {/* Purchase Confirmation / Feedback */}
              {justBoughtName && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border-2 border-emerald-400 bg-emerald-950/80 px-3 py-2.5 text-xs text-emerald-100">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>{justBoughtName} gekauft & vor dem Autohaus ausgeliefert!</span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenGarage}
                    className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[11px] font-extrabold text-zinc-950 hover:bg-emerald-300"
                  >
                    Zur Garage
                  </button>
                </div>
              )}

              <div className="mt-3.5">
                {!confirming ? (
                  <button
                    type="button"
                    disabled={!canAfford || busy}
                    onClick={() => setConfirming(true)}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 border-zinc-950 py-3 text-sm font-extrabold shadow-[0_4px_0_#09090b] transition ${
                      canAfford
                        ? 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300 active:translate-y-0.5'
                        : 'cursor-not-allowed bg-zinc-700 text-zinc-400'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {canAfford
                      ? `${selected.name} kaufen · $${selected.price.toLocaleString('de-DE')}`
                      : `Nicht genug Geld ($${(selected.price - totalFunds).toLocaleString('de-DE')} fehlen)`}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      className="flex-1 rounded-xl border-2 border-zinc-950 bg-zinc-700 py-2.5 text-xs font-bold text-white hover:bg-zinc-600"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmPurchase}
                      className="flex-[2] rounded-xl border-2 border-zinc-950 bg-amber-400 py-2.5 text-sm font-extrabold text-zinc-950 shadow-[0_3px_0_#09090b] hover:bg-amber-300"
                    >
                      Kauf bestätigen (-${selected.price.toLocaleString('de-DE')})
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
