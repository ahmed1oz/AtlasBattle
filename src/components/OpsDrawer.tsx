import React, { useState } from 'react';
import { X, Radio, Crosshair, ShieldAlert, Eye } from 'lucide-react';
import { GameState, OperationId, TheaterId } from '../game/types';
import { FACTIONS } from '../game/factions';
import { THEATERS } from '../game/theaters';
import { WEAPONS } from '../game/weapons';
import { areAtWar } from '../game/engine';
import { getAvailableOperations, getUnitTerrain } from '../game/tacticsEngine';

interface OpsDrawerProps {
  gameState: GameState;
  activeTheaterId: TheaterId | null;
  onClose: () => void;
  onExecuteOp: (opId: OperationId, theaterId: TheaterId) => void;
}

export const OpsDrawer: React.FC<OpsDrawerProps> = ({
  gameState,
  activeTheaterId,
  onClose,
  onExecuteOp,
}) => {
  const [tab, setTab] = useState<'ops' | 'doctrine'>('ops');
  const fState = gameState.factions[gameState.playerFactionId];
  const fDef = FACTIONS[gameState.playerFactionId];
  const tid = activeTheaterId ?? fDef.homeTheaters[0] ?? 'ukraine';
  const th = THEATERS[tid];
  const ops = getAvailableOperations(gameState, gameState.playerFactionId);

  const myUnits = gameState.units.filter((u) => u.theaterId === tid && u.factionId === gameState.playerFactionId && u.strength > 0);
  const enemyUnits = gameState.units.filter((u) => u.theaterId === tid && areAtWar(gameState, gameState.playerFactionId, u.factionId) && u.strength > 0);
  const hasDrones = myUnits.some((u) => WEAPONS[u.weaponId]?.category === 'drone' || WEAPONS[u.weaponId]?.category === 'air');
  const hasEw = myUnits.some((u) => WEAPONS[u.weaponId]?.category === 'ew' || WEAPONS[u.weaponId]?.ewRating >= 65);
  const enemyEwCount = enemyUnits.filter((u) => WEAPONS[u.weaponId]?.category === 'ew' || WEAPONS[u.weaponId]?.category === 'air_defense').length;
  const urbanCount = enemyUnits.filter((u) => getUnitTerrain(gameState, u) === 'urban').length;

  const estimateChance = (opId: OperationId, base: number): number => {
    let c = base;
    if (opId === 'isr_recon' && hasDrones) c += 18;
    if (opId === 'ew_jamming') {
      if (hasEw) c += 16;
      c -= Math.min(20, enemyEwCount * 8);
    }
    if ((opId === 'tunnel_ambush' || opId === 'sabotage_raid') && (fDef.isNonState || urbanCount > 0)) c += 14;
    if (opId === 'bunker_buster' && hasDrones) c += 12;
    if (fState.stability >= 70) c += 6;
    return Math.max(12, Math.min(94, c));
  };

  return (
    <div className="fixed right-0 top-12 bottom-12 z-30 w-full max-w-md bg-[#111714]/97 border-l border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-5 py-3.5 border-b border-[#2E3830] flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-none">
            Operations & Intel
          </h3>
          <div className="text-[10px] font-mono text-[#D98A2B] mt-1">
            {th.shortName.toUpperCase()} · {fDef.isNonState ? 'ARMED GROUP DOCTRINE' : 'CONVENTIONAL ARMY'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close operations drawer"
          className="p-1.5 text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 py-2 border-b border-[#232C25] flex items-center gap-1">
        <button
          type="button"
          onClick={() => setTab('ops')}
          className={`px-3 py-1 text-xs cursor-pointer ${tab === 'ops' ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'}`}
        >
          Lucky-Roll Ops ({ops.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('doctrine')}
          className={`px-3 py-1 text-xs cursor-pointer ${tab === 'doctrine' ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'}`}
        >
          Groups vs Armies Guide
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {tab === 'ops' ? (
          <>
            <div className="text-[11px] text-[#9BA599] leading-snug bg-[#151C18] border border-[#232C25] p-3">
              Every operation rolls a <span className="font-mono text-[#EBA346]">01–100</span> check against your live odds. Low rolls trigger <span className="text-[#87D194]">Critical / Clean Success</span>; high rolls risk <span className="text-[#F09278]">Fail or Backfire</span>.
            </div>
            {ops.map((op) => {
              const est = estimateChance(op.id, op.baseChance);
              const canAfford = fState.treasury >= op.costCash && fState.munitions >= op.costAmmo;
              const Icon =
                op.id === 'isr_recon'
                  ? Eye
                  : op.id === 'ew_jamming'
                    ? Radio
                    : op.id === 'tunnel_ambush' || op.id === 'sabotage_raid'
                      ? ShieldAlert
                      : Crosshair;
              return (
                <div key={op.id} className="bg-[#151C18] border border-[#2E3830] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#D98A2B] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-display text-base font-bold text-[#E8EDE5] leading-tight">
                          {op.name}
                        </div>
                        <p className="text-[11px] text-[#9BA599] mt-0.5 leading-snug">{op.shortDesc}</p>
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className={`text-sm font-bold ${est >= 68 ? 'text-[#87D194]' : est >= 50 ? 'text-[#EBA346]' : 'text-[#F09278]'}`}>
                        {est}%
                      </div>
                      <div className="text-[9px] text-[#7D887C]">ODDS</div>
                    </div>
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-[#232C25] flex items-center justify-between gap-2">
                    <div className="font-mono text-[10px] text-[#8B9689]">
                      ${op.costCash}M · {op.costAmmo} ammo
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onExecuteOp(op.id, tid)}
                      className="px-3 py-1 bg-[#D98A2B] text-[#0C1211] font-semibold text-xs hover:bg-[#EBA346] disabled:opacity-40 cursor-pointer"
                    >
                      Launch Op
                    </button>
                  </div>
                  <div className="mt-1.5 text-[10px] text-[#7D887C]">{op.riskNote}</div>
                </div>
              );
            })}
          </>
        ) : (
          <div className="space-y-3 text-xs text-[#C9CFC6] leading-relaxed">
            <div className="bg-[#151C18] border border-[#2E3830] p-3.5">
              <div className="font-display text-base font-bold text-[#EBA346]">
                Why Higher Attack Doesn’t Always Win
              </div>
              <p className="mt-1 text-[11px] text-[#A9B5A5]">
                Combat evaluates terrain cover, flanking angle, infantry screens, armor penetration, suppression/morale shock, active protection intercepts, and a 01–100 roll.
              </p>
            </div>
            <div className="bg-[#151C18] border border-[#2E3830] p-3.5 space-y-2">
              <div className="font-mono text-[10px] text-[#6FB8F0]">CONVENTIONAL ARMIES</div>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Combined Arms:</strong> Keep infantry close to tanks in cities (+14% bonus). Unescorted tanks inside urban rubble trigger IED traps and take -18% penalty!
              </p>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>APS & Air Defense:</strong> Iron Dome, Patriot, S-400, and tank Trophy APS roll to intercept incoming missiles, ATGMs, and drones.
              </p>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>ISR Recon:</strong> Run Drone Recon Sweeps first to reveal hidden cells (+14% accuracy).
              </p>
            </div>
            <div className="bg-[#151C18] border border-[#2E3830] p-3.5 space-y-2">
              <div className="font-mono text-[10px] text-[#DC7068]">ARMED / RESISTANCE GROUPS</div>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Stealth & Ambush:</strong> Stay hidden in urban rubble, mountains, or forests until spotted. Firing from concealment triggers a devastating Ambush (+22% hit & shock).
              </p>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Shoot & Scoot:</strong> Armed groups and ATGM teams automatically slip back into cover after firing.
              </p>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Pin & Break:</strong> Heavy suppression breaks enemy morale, forcing even superior units to retreat!
              </p>
            </div>
            <div className="bg-[#151C18] border border-[#2E3830] p-3.5 space-y-2">
              <div className="font-mono text-[10px] text-[#87D194]">FLANKING & PINNING</div>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Flank / Rear:</strong> Hit enemies from the side (+14%) or behind (+22%) to bypass trenches and heavy frontal armor.
              </p>
              <p className="text-[11px] text-[#A9B5A5]">
                • <strong>Armor Overmatch:</strong> Small arms bounce off MBTs (-26%). Counter tanks with ATGMs, top-attack FPV drones, or urban ambushes.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
