import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { FactionId, GameState } from '../game/types';
import { FACTIONS, FACTION_LIST } from '../game/factions';
import { getRelation } from '../game/engine';

interface DiplomacyDrawerProps {
  gameState: GameState;
  onClose: () => void;
  onDiplomacyAction: (
    targetId: FactionId,
    action: 'declare_war' | 'ceasefire' | 'alliance' | 'send_aid' | 'fund_proxy' | 'impose_sanctions' | 'lift_sanctions'
  ) => void;
  onToggleChokepoint: (chokepointId: string) => void;
}

export const DiplomacyDrawer: React.FC<DiplomacyDrawerProps> = ({
  gameState,
  onClose,
  onDiplomacyAction,
  onToggleChokepoint,
}) => {
  const [filter, setFilter] = useState<'all' | 'war' | 'sanctioned' | 'armed_group'>('all');
  const player = FACTIONS[gameState.playerFactionId];

  const rows = useMemo(() => {
    return FACTION_LIST.filter((f) => {
      if (f.id === gameState.playerFactionId) return false;
      const rel = getRelation(gameState, gameState.playerFactionId, f.id);
      if (filter === 'war') return rel.status === 'war';
      if (filter === 'sanctioned') return gameState.factions[f.id].sanctionedBy.length > 0;
      if (filter === 'armed_group') return f.isNonState;
      return true;
    }).sort((a, b) => {
      const ra = getRelation(gameState, gameState.playerFactionId, a.id);
      const rb = getRelation(gameState, gameState.playerFactionId, b.id);
      if (ra.status === 'war' && rb.status !== 'war') return -1;
      if (rb.status === 'war' && ra.status !== 'war') return 1;
      return ra.score - rb.score;
    });
  }, [gameState, filter]);

  return (
    <div className="fixed right-0 top-12 bottom-12 z-30 w-full max-w-2xl bg-[#111714]/96 border-l border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-5 py-3.5 border-b border-[#2E3830] flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-none">
            Diplomacy, Sanctions & Chokepoints
          </h3>
          <div className="text-[11px] font-mono text-[#8B9689] mt-1">
            {player.name} · Global Tension {gameState.globalTension}% · Oil ${gameState.oilPrice}/bbl
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close diplomacy panel"
          className="p-1.5 text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Maritime Chokepoints Bar */}
      <div className="px-5 py-3 border-b border-[#232C25] bg-[#0E1311]">
        <div className="text-[10px] font-mono text-[#7D887C] mb-2">
          Strategic Energy Chokepoints
        </div>
        <div className="flex flex-wrap gap-2">
          {gameState.chokepoints.map((cp) => (
            <button
              key={cp.id}
              type="button"
              onClick={() => onToggleChokepoint(cp.id)}
              className={`px-3 py-1.5 text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                cp.disrupted
                  ? 'bg-[#3D1D1A] border-[#B8443C] text-[#F2B1A9]'
                  : 'bg-[#151D18] border-[#2E3830] text-[#C9CFC6] hover:border-[#D98A2B]'
              }`}
            >
              {cp.name} · {cp.disrupted ? 'Disrupted' : 'Open'} (+${cp.oilImpact})
            </button>
          ))}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-5 py-2 border-b border-[#232C25] flex items-center gap-1">
        {[
          { id: 'all', label: 'All Actors (29)' },
          { id: 'war', label: 'At War' },
          { id: 'sanctioned', label: 'Sanctioned' },
          { id: 'armed_group', label: 'Armed Groups' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id as 'all' | 'war' | 'sanctioned' | 'armed_group')}
            className={`px-3 py-1 text-xs cursor-pointer whitespace-nowrap ${
              filter === t.id ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Factions Bilateral Table */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1E2620]">
        {rows.map((f) => {
          const rel = getRelation(gameState, gameState.playerFactionId, f.id);
          const playerSanctioned = gameState.factions[f.id].sanctionedBy.includes(gameState.playerFactionId);
          return (
            <div key={f.id} className="px-5 py-3 flex flex-col gap-2 hover:bg-[#161D18]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: f.color }} />
                  <span className="text-sm font-semibold text-[#E8EDE5] truncate">{f.name}</span>
                  <span className="text-[10px] font-mono text-[#7D887C] shrink-0">
                    {f.isNonState ? 'Group' : 'State'}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                  <span
                    className={
                      rel.status === 'war'
                        ? 'text-[#DC7068]'
                        : rel.status === 'allied'
                          ? 'text-[#74B2E3]'
                          : 'text-[#9BA599]'
                    }
                  >
                    {rel.status.toUpperCase()}
                  </span>
                  <span className="text-[#8B9689]">
                    {rel.score >= 0 ? '+' : ''}{rel.score}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {rel.status === 'war' ? (
                  <button
                    type="button"
                    onClick={() => onDiplomacyAction(f.id, 'ceasefire')}
                    className="px-2.5 py-1 text-[11px] bg-[#1D2821] border border-[#3E5242] text-[#C9CFC6] hover:border-[#EBA346] cursor-pointer"
                  >
                    Propose Ceasefire
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDiplomacyAction(f.id, 'declare_war')}
                    className="px-2.5 py-1 text-[11px] bg-[#2D1816] border border-[#72322D] text-[#E5A39E] hover:bg-[#3E201D] cursor-pointer"
                  >
                    Declare War
                  </button>
                )}

                {rel.status !== 'war' && rel.status !== 'allied' && (
                  <button
                    type="button"
                    onClick={() => onDiplomacyAction(f.id, 'alliance')}
                    className="px-2.5 py-1 text-[11px] bg-[#182530] border border-[#35546E] text-[#A8CBE8] hover:border-[#74B2E3] cursor-pointer"
                  >
                    Alliance ($60M)
                  </button>
                )}

                {f.isNonState ? (
                  <button
                    type="button"
                    onClick={() => onDiplomacyAction(f.id, 'fund_proxy')}
                    className="px-2.5 py-1 text-[11px] bg-[#272215] border border-[#5B4D29] text-[#E3CA62] hover:border-[#EBA346] cursor-pointer"
                  >
                    Fund Proxy ($50M)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDiplomacyAction(f.id, 'send_aid')}
                    className="px-2.5 py-1 text-[11px] bg-[#18241D] border border-[#34503C] text-[#9DC4A6] hover:border-[#8FB38A] cursor-pointer"
                  >
                    Send Aid ($80M)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDiplomacyAction(f.id, playerSanctioned ? 'lift_sanctions' : 'impose_sanctions')}
                  className="px-2.5 py-1 text-[11px] bg-[#1A201D] border border-[#36403A] text-[#C9CFC6] hover:border-[#D98A2B] cursor-pointer"
                >
                  {playerSanctioned ? 'Lift Sanctions' : 'Impose Sanctions'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
