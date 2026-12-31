import React, { useMemo } from 'react';
import { X, Truck, Flame, Wrench, ShieldCheck, Route } from 'lucide-react';
import { GameState, TheaterId } from '../game/types';
import { FACTIONS } from '../game/factions';
import { THEATERS } from '../game/theaters';

interface LogisticsDrawerProps {
  gameState: GameState;
  activeTheaterId: TheaterId | null;
  onClose: () => void;
  onMotorizeHub: (hubId: string) => void;
  onBridgeAction: (roadId: string, action: 'sabotage' | 'repair') => void;
  onStabilizeDistrict: (theaterId: TheaterId, name: string) => void;
}

export const LogisticsDrawer: React.FC<LogisticsDrawerProps> = ({
  gameState,
  activeTheaterId,
  onClose,
  onMotorizeHub,
  onBridgeAction,
  onStabilizeDistrict,
}) => {
  const thId = activeTheaterId ?? FACTIONS[gameState.playerFactionId].homeTheaters[0] ?? 'ukraine';
  const th = THEATERS[thId];

  const hubs = useMemo(
    () => (gameState.supplyHubs ?? []).filter((h) => h.theaterId === thId),
    [gameState.supplyHubs, thId]
  );

  const bridges = useMemo(
    () => (gameState.roads ?? []).filter((r) => r.theaterId === thId && r.kind === 'bridge'),
    [gameState.roads, thId]
  );

  const districts = useMemo(
    () => th.landmarks.filter((l) => l.terrain !== 'water').slice(0, 6),
    [th]
  );

  return (
    <aside className="fixed right-3 top-14 bottom-14 z-30 w-[min(94vw,410px)] bg-[#101613]/97 border border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-4 py-3 border-b border-[#2E3830] flex items-center justify-between bg-[#141C17]">
        <div>
          <div className="font-mono text-[10px] tracking-widest text-[#D98A2B]">
            LOGISTICS &amp; INFRASTRUCTURE · {th.shortName.toUpperCase()}
          </div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-tight">
            Supply Hubs, Bridges &amp; Stability
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Logistics"
          className="text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Fuel Depots & Supply Hubs */}
        <section className="space-y-2">
          <div className="font-mono text-[10px] text-[#EBA346] flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5" /> SUPPLY HUBS &amp; FUEL DEPOTS
          </div>
          {hubs.map((hub) => {
            const isFriendly = hub.controller === gameState.playerFactionId;
            const cost = 35 + hub.motorization * 25;
            return (
              <div key={hub.id} className="bg-[#141B17] border border-[#2A332C] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#E8EDE5] truncate">{hub.name}</span>
                  <span className="font-mono text-[9.5px] text-[#8B9689] uppercase shrink-0">
                    {hub.kind.replace(/_/g, ' ')} · {FACTIONS[hub.controller]?.shortName}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#9BA599]">
                  <span>STOCK {hub.stockpile}% · MOTOR T{hub.motorization}/3</span>
                  {hub.disrupted && <span className="text-[#F07568]">SABOTAGED</span>}
                </div>
                {isFriendly && (
                  <button
                    type="button"
                    disabled={hub.motorization >= 3}
                    onClick={() => onMotorizeHub(hub.id)}
                    className="mt-2 w-full py-1.5 text-[10.5px] font-mono bg-[#1A241E] border border-[#2E3830] text-[#D4DAD1] hover:border-[#D98A2B] disabled:opacity-40 cursor-pointer"
                  >
                    {hub.motorization >= 3 ? 'MAX CONVOY REACH (T3)' : `Motorize Truck Fleet · $${cost}M`}
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Destructible Bridges */}
        <section className="space-y-2">
          <div className="font-mono text-[10px] text-[#EBA346] flex items-center gap-1.5">
            <Route className="w-3.5 h-3.5" /> KEY BRIDGES &amp; CROSSINGS
          </div>
          {bridges.length === 0 ? (
            <div className="text-[11px] text-[#7D887C]">No major river bridges on this sector.</div>
          ) : (
            bridges.map((br) => (
              <div key={br.id} className="bg-[#141B17] border border-[#2A332C] p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-[#E8EDE5] font-medium truncate">
                    {br.fromName} — {br.toName}
                  </div>
                  <div className={`font-mono text-[9.5px] ${br.status === 'destroyed' ? 'text-[#F07568]' : 'text-[#87D194]'}`}>
                    {br.status.toUpperCase()} · {br.status === 'destroyed' ? 'SUPPLY CUT' : 'PASSABLE'}
                  </div>
                </div>
                {br.status === 'destroyed' ? (
                  <button
                    type="button"
                    onClick={() => onBridgeAction(br.id, 'repair')}
                    className="px-2.5 py-1 text-[10px] font-mono bg-[#1A241E] border border-[#4B89B8] text-[#CFE8FC] hover:bg-[#24394A] flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Wrench className="w-3 h-3" /> $25M
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onBridgeAction(br.id, 'sabotage')}
                    className="px-2.5 py-1 text-[10px] font-mono bg-[#241816] border border-[#8E3A33] text-[#F09278] hover:bg-[#33201E] flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Flame className="w-3 h-3" /> Blow
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        {/* Civilian Stability & Local Intel */}
        <section className="space-y-2">
          <div className="font-mono text-[10px] text-[#EBA346] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> DISTRICT STABILITY (REBEL INC. MODEL)
          </div>
          {districts.map((lm) => {
            const stab = gameState.districtStability?.[`${thId}:${lm.name}`] ?? 60;
            return (
              <div key={lm.name} className="bg-[#141B17] border border-[#2A332C] px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-[#E8EDE5] truncate">{lm.name}</div>
                  <div className="font-mono text-[9.5px] text-[#9BA599] flex items-center gap-2 mt-0.5">
                    <span className={stab < 45 ? 'text-[#F07568]' : stab >= 70 ? 'text-[#87D194]' : 'text-[#EBA346]'}>
                      {stab}% STABLE
                    </span>
                    <span>·</span>
                    <span>{stab < 50 ? 'High Ambush Risk' : 'Secure Comms'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={stab >= 95}
                  onClick={() => onStabilizeDistrict(thId, lm.name)}
                  className="px-2 py-1 text-[10px] font-mono bg-[#1A241E] border border-[#2E3830] text-[#D4DAD1] hover:border-[#87D194] disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  Stabilize $20M
                </button>
              </div>
            );
          })}
        </section>
      </div>
    </aside>
  );
};
