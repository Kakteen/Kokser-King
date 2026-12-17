import React, { useMemo, useState } from 'react';
import { ShoppingBag, Search, Check, X, Home, Coins, AlertCircle } from 'lucide-react';
import { SHOP_BY_ID, ShopDef, ShopItemDef } from '../game/shopsData';
import type { GameState } from '../game/types';

interface ShopModalProps {
  shopId: string;
  gameState: GameState;
  isMultiplayer: boolean;
  onClose: () => void;
  onBuyShopItem: (shopId: string, itemId: string, quantity: number) => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  shopId,
  gameState,
  onClose,
  onBuyShopItem,
}) => {
  const shop: ShopDef | undefined = SHOP_BY_ID[shopId];
  const [selectedCategory, setSelectedCategory] = useState<string>('Alle');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const categories = useMemo(() => {
    if (!shop) return ['Alle'];
    const set = new Set<string>(['Alle']);
    for (const item of shop.items) {
      set.add(item.category);
    }
    return Array.from(set);
  }, [shop]);

  const filteredItems = useMemo(() => {
    if (!shop) return [];
    return shop.items.filter((item) => {
      const matchCat = selectedCategory === 'Alle' || item.category === selectedCategory;
      const matchSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [shop, selectedCategory, searchQuery]);

  if (!shop) return null;

  const totalFunds = gameState.bank + gameState.cash;

  const getQty = (id: string) => quantities[id] || 1;
  const setQty = (id: string, q: number) => {
    setQuantities((prev) => ({ ...prev, [id]: Math.max(1, Math.min(99, q)) }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-700/80 bg-[#0d121d] text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900"
              style={{ color: shop.accentColor }}
            >
              <ShoppingBag className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold tracking-tight text-white">{shop.name}</h2>
                <span
                  className="rounded border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    borderColor: `${shop.accentColor}66`,
                    color: shop.accentColor,
                    backgroundColor: 'rgba(15,23,42,0.85)',
                  }}
                >
                  {shop.vendorName} ({shop.vendorRole})
                </span>
              </div>
              <p className="text-xs text-zinc-400">{shop.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 sm:block">
              <div className="text-[10px] uppercase text-zinc-400">Dein Guthaben (Bank + Bar)</div>
              <div className="font-mono-num text-sm font-bold text-emerald-400">
                ${totalFunds.toLocaleString('de-DE')}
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
        </div>

        {/* Toolbar: Categories & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/60 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white shadow'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Artikel suchen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Product Catalog Grid */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item: ShopItemDef) => {
            const qty = getQty(item.id);
            const totalPrice = item.price * qty;
            const canAfford = totalFunds >= totalPrice;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 transition hover:border-zinc-700"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-9 w-9 shrink-0 rounded-lg border border-white/10 shadow-inner flex items-center justify-center font-bold text-white text-xs"
                        style={{ backgroundColor: item.color }}
                      >
                        {item.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-display text-sm font-bold text-white">{item.name}</h4>
                        <span className="text-[11px] text-zinc-400">{item.category}</span>
                      </div>
                    </div>
                    {item.rarity && (
                      <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-zinc-700">
                        {item.rarity}
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-300">{item.description}</p>
                </div>

                <div className="mt-4 border-t border-zinc-800/80 pt-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">Preis pro Stk:</span>
                    <span className="font-mono-num text-sm font-bold text-amber-400">
                      ${item.price.toLocaleString('de-DE')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded border border-zinc-700 bg-zinc-950">
                      <button
                        type="button"
                        onClick={() => setQty(item.id, qty - 1)}
                        className="px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                      >
                        -
                      </button>
                      <span className="font-mono-num px-2.5 text-xs font-bold text-white">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty(item.id, qty + 1)}
                        className="px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyShopItem(shop.id, item.id, qty)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                        canAfford
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow'
                          : 'cursor-not-allowed border border-zinc-700 bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" />
                      Kaufen (${totalPrice.toLocaleString('de-DE')})
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
