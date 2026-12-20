import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  History,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { ITEMS } from '../game/gameData';
import {
  computeListingFairPrice,
  evaluateListingPriceInterest,
  getDemandLabel,
} from '../game/phoneApps';
import type { GameState, MarketListing } from '../game/types';
import { NpcAvatar } from './NpcAvatar';

interface PhoneMarketAppProps {
  state: GameState;
  onCreateListing: (itemId: string, quantity: number, unitPrice: number) => void;
  onUpdateListing: (listingId: string, remainingQuantity: number, unitPrice: number) => void;
  onCancelListing: (listingId: string) => void;
}

function getInterestColor(level: MarketListing['interestLevel']): string {
  switch (level) {
    case 'hoch':
      return 'text-emerald-400';
    case 'normal':
      return 'text-sky-300';
    case 'niedrig':
      return 'text-amber-400';
    case 'zu_teuer':
      return 'text-red-400';
  }
}

export const PhoneMarketApp: React.FC<PhoneMarketAppProps> = ({
  state,
  onCreateListing,
  onUpdateListing,
  onCancelListing,
}) => {
  const ownedProducts = useMemo(
    () =>
      Object.entries(state.backpack)
        .filter(([id, qty]) => qty > 0 && ITEMS[id]?.category === 'product')
        .map(([id, qty]) => ({ item: ITEMS[id], qty })),
    [state.backpack]
  );

  const [selectedItemId, setSelectedItemId] = useState<string>(ownedProducts[0]?.item.id ?? '');
  const activeItemId = ownedProducts.some((o) => o.item.id === selectedItemId)
    ? selectedItemId
    : ownedProducts[0]?.item.id ?? '';
  const maxQty = activeItemId ? state.backpack[activeItemId] ?? 0 : 0;

  const [quantity, setQuantity] = useState<number>(1);
  const clampedQty = Math.max(1, Math.min(maxQty || 1, quantity));

  const fairUnitPrice = useMemo(
    () => (activeItemId ? Math.round(computeListingFairPrice(activeItemId, state)) : 25),
    [activeItemId, state]
  );
  const [unitPrice, setUnitPrice] = useState<number>(fairUnitPrice);

  useEffect(() => {
    if (activeItemId) {
      setUnitPrice(Math.max(1, Math.round(computeListingFairPrice(activeItemId, state))));
      setQuantity(1);
    }
  }, [activeItemId]);

  const priceEval = useMemo(
    () =>
      activeItemId
        ? evaluateListingPriceInterest(activeItemId, Math.max(1, unitPrice), state)
        : null,
    [activeItemId, unitPrice, state]
  );

  const totalValue = Math.max(1, clampedQty) * Math.max(1, Math.round(unitPrice || 1));

  // Inline listing editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState<number>(1);
  const [editPrice, setEditPrice] = useState<number>(10);

  const activeListings = useMemo(
    () => (state.marketListings ?? []).filter((l) => l.status === 'active' && l.remainingQuantity > 0),
    [state.marketListings]
  );
  const pastListings = useMemo(
    () => (state.marketListings ?? []).filter((l) => l.status !== 'active').slice(0, 8),
    [state.marketListings]
  );
  const salesHistory = useMemo(() => state.marketSales ?? [], [state.marketSales]);

  // Trending products strip
  const topTrending = useMemo(() => {
    const demandMap = state.marketDemand ?? {};
    return Object.values(ITEMS)
      .filter((it) => it.category === 'product')
      .map((it) => ({
        item: it,
        demand: demandMap[it.id] ?? 1.0,
      }))
      .sort((a, b) => b.demand - a.demand)
      .slice(0, 5);
  }, [state.marketDemand]);

  const totalRevenue = salesHistory.reduce((sum, s) => sum + s.totalEarned, 0);

  return (
    <div className="space-y-5">
      {/* Live Market Demand Strip */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-3.5">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-display flex items-center gap-1.5 font-bold text-white">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Aktuelle Marktnachfrage
          </span>
          <span className="font-mono-num text-zinc-400">
            Marktumsatz: <strong className="text-emerald-400">${totalRevenue.toLocaleString('de-DE')}</strong>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {topTrending.map(({ item, demand }) => {
            const info = getDemandLabel(demand);
            const pctDelta = Math.round((demand - 1) * 100);
            return (
              <div
                key={item.id}
                className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-2 text-xs"
              >
                <div className="flex items-center gap-1.5 truncate font-semibold text-zinc-100">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </div>
                <div className="font-mono-num mt-0.5 flex items-center justify-between text-[11px]">
                  <span
                    className={
                      info.tone === 'hot'
                        ? 'font-semibold text-emerald-400'
                        : info.tone === 'good'
                          ? 'text-sky-300'
                          : 'text-zinc-400'
                    }
                  >
                    {info.label}
                  </span>
                  <span className={pctDelta >= 0 ? 'text-emerald-400' : 'text-zinc-500'}>
                    {pctDelta >= 0 ? `+${pctDelta}%` : `${pctDelta}%`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Create Offer Form */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold text-white">
              <ShoppingBag className="h-4 w-4 text-sky-400" />
              Ware zum Verkauf einstellen
            </h3>
            <span className="font-mono-num text-xs text-zinc-400">
              {ownedProducts.length} Sorten im Rucksack
            </span>
          </div>

          {ownedProducts.length === 0 ? (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-400">
              Du hast aktuell keine verkaufbaren Sorten im Rucksack. Ernte eigene Pflanzen in deiner
              Wohnung oder verarbeite Chargen im Labor, um sie hier frei anzubieten.
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Select Strain */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-400">
                  1. Sorte aus Inventar wählen
                </label>
                <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-1">
                  {ownedProducts.map(({ item, qty }) => {
                    const isSel = activeItemId === item.id;
                    const refPrice = Math.round(computeListingFairPrice(item.id, state));
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedItemId(item.id)}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          isSel
                            ? 'border-sky-500 bg-sky-950/40 text-white'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm"
                            style={{ backgroundColor: item.color }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{item.name}</div>
                            <div className="font-mono-num text-[11px] text-zinc-400">
                              Richtwert ~${refPrice}/Stk.
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0 font-bold text-emerald-400">
                          {qty}×
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity & Unit Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                    2. Menge (max. {maxQty})
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(1, clampedQty - 1))}
                      className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm font-bold text-white hover:bg-zinc-800"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={maxQty}
                      value={clampedQty}
                      onChange={(e) =>
                        setQuantity(Math.max(1, Math.min(maxQty, Math.floor(Number(e.target.value) || 1))))
                      }
                      className="font-mono-num min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-center text-sm font-bold text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.min(maxQty, clampedQty + 1))}
                      className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm font-bold text-white hover:bg-zinc-800"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                    3. Preis pro Stück ($)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                    className="font-mono-num min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm font-bold text-amber-300"
                  />
                </div>
              </div>

              {/* Price Presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Günstig (-15%)', mult: 0.85 },
                  { label: 'Richtpreis', mult: 1.0 },
                  { label: 'Gewinn (+15%)', mult: 1.15 },
                  { label: 'Hoch (+35%)', mult: 1.35 },
                ].map((preset) => {
                  const val = Math.max(1, Math.round(fairUnitPrice * preset.mult));
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setUnitPrice(val)}
                      className="min-h-[36px] rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-[11px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Total & Forecast Summary */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Automatischer Gesamtwert</span>
                  <span className="font-mono-num text-base font-extrabold text-emerald-400">
                    ${totalValue.toLocaleString('de-DE')}
                  </span>
                </div>
                {priceEval && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">Nachfrage-Prognose</span>
                    <span className={`font-semibold ${getInterestColor(priceEval.interestLevel)}`}>
                      {priceEval.interestLabel}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!activeItemId || maxQty < 1 || unitPrice < 1}
                onClick={() =>
                  onCreateListing(activeItemId, clampedQty, Math.max(1, Math.round(unitPrice)))
                }
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Angebot für ${totalValue.toLocaleString('de-DE')} veröffentlichen
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Active Listings & Sales History */}
        <div className="space-y-4 lg:col-span-7">
          {/* Active Listings */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display flex items-center gap-2 text-sm font-bold text-white">
                <Package className="h-4 w-4 text-amber-400" />
                Aktive Angebote ({activeListings.length})
              </h3>
              <span className="text-[11px] text-zinc-400">
                Kunden kaufen automatisch je nach Preis &amp; Nachfrage
              </span>
            </div>

            {activeListings.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs text-zinc-400">
                Noch keine aktiven Marktangebote. Stelle links eine Sorte ein, um automatisch Kunden
                anzulocken.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeListings.map((listing) => {
                  const item = ITEMS[listing.itemId];
                  const isEditing = editingId === listing.id;
                  const stockPlusOwned = listing.remainingQuantity + (state.backpack[listing.itemId] ?? 0);

                  return (
                    <div
                      key={listing.id}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: item?.color ?? '#10b981' }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {item?.name ?? listing.itemId}
                            </div>
                            <div className="font-mono-num text-[11px] text-zinc-400">
                              Bestand: <strong className="text-zinc-200">{listing.remainingQuantity}</strong> /{' '}
                              {listing.initialQuantity} Stk. · Preis:{' '}
                              <strong className="text-amber-300">${listing.unitPrice}/Stk.</strong> · Restwert:{' '}
                              <strong className="text-emerald-400">
                                ${(listing.remainingQuantity * listing.unitPrice).toLocaleString('de-DE')}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className={`text-[11px] font-bold ${getInterestColor(listing.interestLevel)}`}>
                            {listing.interestLabel}
                          </div>
                          <div className="font-mono-num text-[11px] text-zinc-500">
                            {listing.viewsCount} Aufrufe
                            {listing.rejectionsCount > 0 ? ` · ${listing.rejectionsCount}× abgelehnt` : ''}
                          </div>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="flex flex-wrap items-end gap-2 border-t border-zinc-800 pt-2.5">
                          <div className="w-28">
                            <label className="mb-1 block text-[11px] text-zinc-400">
                              Menge (max. {stockPlusOwned})
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={stockPlusOwned}
                              value={editQty}
                              onChange={(e) =>
                                setEditQty(
                                  Math.max(1, Math.min(stockPlusOwned, Math.floor(Number(e.target.value) || 1)))
                                )
                              }
                              className="font-mono-num min-h-[40px] w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-bold text-white"
                            />
                          </div>
                          <div className="w-28">
                            <label className="mb-1 block text-[11px] text-zinc-400">Stückpreis ($)</label>
                            <input
                              type="number"
                              min={1}
                              value={editPrice}
                              onChange={(e) =>
                                setEditPrice(Math.max(1, Math.round(Number(e.target.value) || 1)))
                              }
                              className="font-mono-num min-h-[40px] w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-bold text-amber-300"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateListing(listing.id, editQty, editPrice);
                              setEditingId(null);
                            }}
                            className="flex min-h-[40px] items-center gap-1 rounded bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Speichern
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[40px] rounded border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-300 hover:bg-zinc-800"
                          >
                            Abbrechen
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(listing.id);
                              setEditQty(listing.remainingQuantity);
                              setEditPrice(listing.unitPrice);
                            }}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Preis / Menge ändern
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancelListing(listing.id)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-900/60 bg-red-950/30 px-3 text-xs font-semibold text-red-300 hover:bg-red-950/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Zurückziehen
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {pastListings.length > 0 && (
              <div className="border-t border-zinc-800 pt-2.5 text-[11px] text-zinc-500">
                Beendete Angebote:{' '}
                {pastListings
                  .map(
                    (pl) =>
                      `${ITEMS[pl.itemId]?.name ?? pl.itemId} (${pl.status === 'sold_out' ? 'Ausverkauft' : 'Zurückgezogen'})`
                  )
                  .join(' · ')}
              </div>
            )}
          </div>

          {/* Sales History */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-3">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold text-white">
              <History className="h-4 w-4 text-emerald-400" />
              Verkaufshistorie ({salesHistory.length})
            </h3>
            {salesHistory.length === 0 ? (
              <div className="text-xs text-zinc-400">
                Noch keine Marktverkäufe abgeschlossen. Sobald ein Kunde dein Angebot kauft, erscheint
                der Umsatz hier.
              </div>
            ) : (
              <div className="max-h-56 divide-y divide-zinc-800/80 overflow-y-auto">
                {salesHistory.map((sale) => {
                  const item = ITEMS[sale.itemId];
                  return (
                    <div
                      key={sale.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <NpcAvatar
                          npcId={sale.buyerNpcId}
                          name={sale.buyerName}
                          shirtColor="#047857"
                          hairColor="#18181b"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {sale.buyerName} kaufte{' '}
                            <span className="text-emerald-400">
                              {sale.quantitySold}× {item?.name ?? sale.itemId}
                            </span>
                          </div>
                          <div className="font-mono-num text-[11px] text-zinc-400">
                            ${sale.unitPrice}/Stk. ·{' '}
                            {new Date(sale.soldAt).toLocaleTimeString('de-DE', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            Uhr
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num shrink-0 text-sm font-bold text-emerald-400">
                        +${sale.totalEarned.toLocaleString('de-DE')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
