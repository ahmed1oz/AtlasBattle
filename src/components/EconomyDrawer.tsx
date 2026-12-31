import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { GameState, TheaterId, WeaponCategory } from '../game/types';
import { FACTIONS } from '../game/factions';
import { THEATER_LIST } from '../game/theaters';
import { getAvailableWeaponsForFaction } from '../game/engine';

interface EconomyDrawerProps {
  gameState: GameState;
  onClose: () => void;
  onProcure: (weaponId: string, theaterId: TheaterId) => void;
  onSetMobilization: (level: number) => void;
}

export const EconomyDrawer: React.FC<EconomyDrawerProps> = ({
  gameState,
  onClose,
  onProcure,
  onSetMobilization,
}) => {
  const fDef = FACTIONS[gameState.playerFactionId];
  const fState = gameState.factions[gameState.playerFactionId];
  const [catFilter, setCatFilter] = useState<'all' | WeaponCategory>('all');
  const [deployTheater, setDeployTheater] = useState<TheaterId>(
    gameState.activeTheaterId ?? fDef.homeTheaters[0] ?? 'ukraine'
  );

  const catalog = useMemo(() => {
    return getAvailableWeaponsForFaction(gameState, gameState.playerFactionId).filter(
      (w) => catFilter === 'all' || w.category === catFilter
    );
  }, [gameState, catFilter]);

  const sanctionPenaltyPct = Math.min(65, fState.sanctionedBy.length * 11);

  return (
    <div className="fixed right-0 top-12 bottom-12 z-30 w-full max-w-xl bg-[#111714]/96 border-l border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-5 py-3.5 border-b border-[#2E3830] flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-none">
            Economy & Arms Procurement
          </h3>
          <div className="text-[11px] font-mono text-[#8B9689] mt-1">
            {fDef.name} · {gameState.currentYear} Catalog
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close economy panel"
          className="p-1.5 text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Economy Summary */}
      <div className="px-5 py-4 border-b border-[#232C25] grid grid-cols-4 gap-3 font-mono text-xs">
        <div>
          <div className="text-[#7D887C] text-[10px]">Treasury</div>
          <div className="text-base font-semibold text-[#E8EDE5]">${fState.treasury}M</div>
          <div className="text-[10px] text-[#8FB38A]">+{fState.incomePerTurn}/turn</div>
        </div>
        <div>
          <div className="text-[#7D887C] text-[10px]">Munitions</div>
          <div className="text-base font-semibold text-[#E8EDE5]">{fState.munitions}</div>
          <div className="text-[10px] text-[#8B9689]">Fuel {fState.fuel}</div>
        </div>
        <div>
          <div className="text-[#7D887C] text-[10px]">Manpower</div>
          <div className="text-base font-semibold text-[#E8EDE5]">{fState.manpower.toFixed(0)}k</div>
          <div className="text-[10px] text-[#8B9689]">Oil {fState.oilOutput}/t</div>
        </div>
        <div>
          <div className="text-[#7D887C] text-[10px]">Sanctions</div>
          <div className={`text-base font-semibold ${sanctionPenaltyPct > 0 ? 'text-[#DC7068]' : 'text-[#8FB38A]'}`}>
            -{sanctionPenaltyPct}%
          </div>
          <div className="text-[10px] text-[#8B9689]">Brent ${gameState.oilPrice}</div>
        </div>
      </div>

      {/* Mobilization & Deployment Theater Controls */}
      <div className="px-5 py-3 border-b border-[#232C25] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[#8B9689]">Mobilization</span>
          <div className="flex bg-[#0C1211] border border-[#2E3830]">
            {[
              { lvl: 1, label: 'Peace' },
              { lvl: 2, label: 'Partial' },
              { lvl: 3, label: 'Total War' },
            ].map((m) => (
              <button
                key={m.lvl}
                type="button"
                onClick={() => onSetMobilization(m.lvl)}
                className={`px-2.5 py-1 whitespace-nowrap cursor-pointer ${
                  fState.mobilizationLevel === m.lvl ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[#8B9689]">Deploy To</span>
          <select
            value={deployTheater}
            onChange={(e) => setDeployTheater(e.target.value as TheaterId)}
            className="bg-[#0C1211] border border-[#2E3830] px-2.5 py-1 text-xs text-[#E1E6DE] focus:outline-none focus:border-[#D98A2B]"
          >
            {THEATER_LIST.map((t) => (
              <option key={t.id} value={t.id}>
                {t.shortName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter */}
      <div className="px-5 py-2 border-b border-[#232C25] flex items-center gap-1 overflow-x-auto">
        {[
          { id: 'all', label: 'All' },
          { id: 'armor', label: 'Tanks' },
          { id: 'ifv', label: 'IFV' },
          { id: 'artillery', label: 'Artillery' },
          { id: 'missile', label: 'Missiles' },
          { id: 'drone', label: 'Drones' },
          { id: 'air_defense', label: 'Air Def' },
          { id: 'air', label: 'Air' },
          { id: 'naval', label: 'Naval' },
          { id: 'infantry', label: 'Infantry' },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id as 'all' | WeaponCategory)}
            className={`px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
              catFilter === c.id ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Real-World Weapons Catalog */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1E2620]">
        {catalog.map((w) => {
          const canAfford = fState.treasury >= w.cost && fState.manpower >= w.manpowerCost;
          return (
            <div key={w.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#161D18]">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-semibold text-[#E8EDE5] truncate">{w.name}</span>
                  <span className="text-[10px] font-mono text-[#8B9689] shrink-0">{w.origin}</span>
                </div>
                <div className="text-[11px] text-[#9BA599] mt-0.5">{w.realSpec}</div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-[#7D887C]">
                  <span>SOFT {w.softAttack}</span>
                  <span>HARD {w.hardAttack}</span>
                  <span>DEF {w.defense}</span>
                  <span>RNG {w.range}</span>
                  <span>MOV {w.move}</span>
                  <span>EW {w.ewRating}</span>
                </div>
              </div>
              <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                <div className="font-mono text-xs text-[#E8EDE5]">
                  ${w.cost}M · {w.manpowerCost}k
                </div>
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onProcure(w.id, deployTheater)}
                  className={`px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    canAfford
                      ? 'bg-[#D98A2B] text-[#0C1211] hover:bg-[#EBA346] cursor-pointer'
                      : 'bg-[#1D2520] text-[#5F6A5E] cursor-not-allowed'
                  }`}
                >
                  Procure
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
