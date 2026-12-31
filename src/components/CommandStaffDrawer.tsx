import React, { useMemo, useState } from 'react';
import { X, Award, Coins, Eye, ShieldAlert, Users, HeartHandshake, Zap } from 'lucide-react';
import { CouncilSeat, EspionageAction, FactionId, GameState, Officer } from '../game/types';
import { FACTIONS } from '../game/factions';
import { getCouncilBonuses } from '../game/officers';

interface CommandStaffDrawerProps {
  gameState: GameState;
  onClose: () => void;
  onAssignSeat: (officerId: string, seat: CouncilSeat) => void;
  onRewardOfficer: (officerId: string, kind: 'stipend' | 'promote') => void;
  onDispatchSpy: (officerId: string, targetFactionId: FactionId, action: EspionageAction) => void;
}

const SEAT_LABELS: Record<CouncilSeat, string> = {
  commander: 'Commander',
  chief_of_staff: 'Chief of Staff',
  logistics_chief: 'Logistics Chief',
  intel_director: 'Intel Director',
  field_marshal: 'Field Marshal',
  none: 'Reserve',
};

const MOOD_CLASS: Record<Officer['mood'], string> = {
  resolute: 'mood-resolute border-[#D98A2B]/70',
  strained: 'mood-strained border-[#6D8BA0]/70',
  disloyal: 'mood-disloyal border-[#DC7068]',
  fury: 'mood-fury border-[#EBA346]',
};

const GUANXI_COLOR: Record<string, string> = {
  comrade: 'text-[#87D194]',
  mentor: 'text-[#73C2FB]',
  rival: 'text-[#EBA346]',
  grudge: 'text-[#F07568]',
};

export const CommandStaffDrawer: React.FC<CommandStaffDrawerProps> = ({
  gameState,
  onClose,
  onAssignSeat,
  onRewardOfficer,
  onDispatchSpy,
}) => {
  const [tab, setTab] = useState<'roster' | 'guanxi' | 'espionage'>('roster');
  const [selectedSpyId, setSelectedSpyId] = useState<string>('');
  const [spyTarget, setSpyTarget] = useState<FactionId>('rus');

  const officers = useMemo(
    () => (gameState.officers ?? []).filter((o) => o.factionId === gameState.playerFactionId),
    [gameState.officers, gameState.playerFactionId]
  );

  const guanxi = useMemo(() => {
    const ids = new Set(officers.map((o) => o.id));
    return (gameState.guanxiEdges ?? []).filter((e) => ids.has(e.aId) && ids.has(e.bId));
  }, [gameState.guanxiEdges, officers]);

  const rivalFactions = useMemo(() => {
    const seen = new Set<FactionId>();
    for (const c of gameState.activeConflicts) {
      [...c.belligerentsA, ...c.belligerentsB].forEach((fid) => {
        if (fid !== gameState.playerFactionId) seen.add(fid);
      });
    }
    return Array.from(seen).slice(0, 8);
  }, [gameState.activeConflicts, gameState.playerFactionId]);

  const effectiveSpyId = selectedSpyId && officers.some((o) => o.id === selectedSpyId) ? selectedSpyId : officers[0]?.id ?? '';
  const effectiveTarget: FactionId = rivalFactions.includes(spyTarget) ? spyTarget : rivalFactions[0] ?? 'rus';
  const bonuses = useMemo(() => getCouncilBonuses(gameState, gameState.playerFactionId), [gameState]);

  const findOfficerName = (id: string) => officers.find((o) => o.id === id)?.name ?? 'Officer';

  return (
    <aside className="fixed right-3 top-14 bottom-14 z-30 w-[min(94vw,430px)] bg-[#101613]/97 border border-[#2E3830] flex flex-col shadow-2xl">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#2E3830] flex items-center justify-between gap-2 bg-[#141C17]">
        <div>
          <div className="font-mono text-[10px] tracking-widest text-[#D98A2B]">
            COMMAND STAFF · {FACTIONS[gameState.playerFactionId].shortName.toUpperCase()}
          </div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-tight">
            Officers, Loyalty &amp; Spies
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Command Staff"
          className="text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Council Bonus Summary (unboxed dot-separated) */}
      <div className="px-4 py-2 border-b border-[#232C25] font-mono text-[10px] text-[#9BA599] flex flex-wrap gap-x-2">
        <span className="text-[#87D194]">HIT +{bonuses.hitBonus}%</span>
        <span>·</span>
        <span className="text-[#EBA346]">MORALE +{bonuses.moraleBonus}%</span>
        <span>·</span>
        <span className="text-[#73C2FB]">SUPPLY +{bonuses.supplyBonus}%</span>
        <span>·</span>
        <span className="text-[#D98A2B]">SPY +{bonuses.spyBonus}%</span>
        {bonuses.lowLoyaltyRisk && (
          <>
            <span>·</span>
            <span className="text-[#F07568] flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" /> DEFECTION RISK
            </span>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#2E3830] text-xs bg-[#0E1412]">
        {[
          { id: 'roster', label: 'Roster & Council', icon: Users },
          { id: 'guanxi', label: 'Guanxi Bonds', icon: HeartHandshake },
          { id: 'espionage', label: 'Espionage', icon: Eye },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex-1 py-2 flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                active ? 'border-[#D98A2B] text-[#EBA346] bg-[#161E19]' : 'border-transparent text-[#8B9689] hover:text-[#E8EDE5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === 'roster' &&
          officers.map((off) => (
            <div key={off.id} className="bg-[#141B17] border border-[#2A332C] p-2.5">
              <div className="flex items-start gap-2.5">
                <img
                  src={off.portraitUrl}
                  alt={off.name}
                  className={`w-14 h-14 object-cover border shrink-0 ${MOOD_CLASS[off.mood]}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-base font-bold text-[#E8EDE5] truncate">
                      {off.name}
                    </span>
                    <span className="font-mono text-[9.5px] text-[#EBA346] shrink-0">
                      LV {off.level}
                    </span>
                  </div>
                  <div className="font-mono text-[9.5px] text-[#9BA599] truncate">
                    {off.rank} · {off.trait} · {off.mood.toUpperCase()}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[9.5px]">
                    <span className={off.loyalty < 36 ? 'text-[#F07568]' : off.loyalty >= 70 ? 'text-[#87D194]' : 'text-[#EBA346]'}>
                      LOYALTY {off.loyalty}%
                    </span>
                    <span className="text-[#5F6A5E]">·</span>
                    <span className="text-[#8B9689]">${off.salary}M/t</span>
                    <span className="text-[#5F6A5E]">·</span>
                    <span className="text-[#8B9689]">W{off.battlesWon}/L{off.battlesLost}</span>
                  </div>
                  <div className="mt-1 h-1 bg-[#222B25] w-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${off.loyalty}%`,
                        backgroundColor: off.loyalty < 36 ? '#C84B3E' : off.loyalty >= 70 ? '#4B9E6D' : '#D98A2B',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-2 text-[10px] text-[#A9B5A5]">{off.traitBonus}</div>

              <div className="mt-2 pt-2 border-t border-[#222B25] flex flex-wrap items-center gap-1.5">
                <select
                  value={off.councilSeat}
                  onChange={(e) => onAssignSeat(off.id, e.target.value as CouncilSeat)}
                  aria-label={`Council seat for ${off.name}`}
                  className="bg-[#0D1310] border border-[#2E3830] text-[10px] font-mono text-[#D4DAD1] px-1.5 py-1 flex-1 min-w-[110px]"
                >
                  {(Object.keys(SEAT_LABELS) as CouncilSeat[]).map((seat) => (
                    <option key={seat} value={seat}>
                      {SEAT_LABELS[seat]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onRewardOfficer(off.id, 'stipend')}
                  className="px-2 py-1 text-[10px] font-mono bg-[#1A241E] border border-[#2E3830] text-[#D4DAD1] hover:border-[#D98A2B] flex items-center gap-1 cursor-pointer"
                >
                  <Coins className="w-3 h-3 text-[#EBA346]" />
                  $25M
                </button>
                <button
                  type="button"
                  onClick={() => onRewardOfficer(off.id, 'promote')}
                  className="px-2 py-1 text-[10px] font-mono bg-[#1A241E] border border-[#2E3830] text-[#D4DAD1] hover:border-[#D98A2B] flex items-center gap-1 cursor-pointer"
                >
                  <Award className="w-3 h-3 text-[#87D194]" />
                  Promote
                </button>
              </div>
            </div>
          ))}

        {tab === 'guanxi' && (
          <div className="space-y-2">
            <p className="text-[11px] text-[#9BA599] leading-snug">
              Personal bonds shape morale, loyalty swings, and whether officers stand firm when a battle turns brutal.
            </p>
            {guanxi.length === 0 ? (
              <div className="text-xs font-mono text-[#6F7B6E] py-6 text-center">No active officer bonds recorded yet.</div>
            ) : (
              guanxi.map((edge) => (
                <div key={edge.id} className="bg-[#141B17] border border-[#2A332C] p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#E8EDE5] font-medium truncate">
                      {findOfficerName(edge.aId)} <span className="text-[#5F6A5E]">↔</span> {findOfficerName(edge.bId)}
                    </span>
                    <span className={`font-mono text-[10px] font-semibold uppercase ${GUANXI_COLOR[edge.kind] ?? 'text-[#C9CFC6]'}`}>
                      {edge.kind} ({edge.strength > 0 ? `+${edge.strength}` : edge.strength})
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#8B9689] mt-1">{edge.note}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'espionage' && (
          <div className="space-y-3">
            <div className="bg-[#141B17] border border-[#2A332C] p-3 space-y-2.5">
              <div>
                <label className="block font-mono text-[9.5px] text-[#8B9689] mb-1">ASSIGN OPERATIVE</label>
                <select
                  value={effectiveSpyId}
                  onChange={(e) => setSelectedSpyId(e.target.value)}
                  className="w-full bg-[#0D1310] border border-[#2E3830] text-xs font-mono text-[#E8EDE5] px-2 py-1.5"
                >
                  {officers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} · {o.archetype.toUpperCase()} · Heat {o.suspicion}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[9.5px] text-[#8B9689] mb-1">TARGET FACTION</label>
                <select
                  value={effectiveTarget}
                  onChange={(e) => setSpyTarget(e.target.value as FactionId)}
                  className="w-full bg-[#0D1310] border border-[#2E3830] text-xs font-mono text-[#E8EDE5] px-2 py-1.5"
                >
                  {rivalFactions.map((fid) => (
                    <option key={fid} value={fid}>
                      {FACTIONS[fid]?.name ?? fid}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {[
                  { id: 'steal_intel' as EspionageAction, label: 'Steal Intel', cost: '$25M', desc: 'Spot hidden units' },
                  { id: 'sabotage_depot' as EspionageAction, label: 'Sabotage Depot', cost: '$35M', desc: 'Hit enemy fuel hub' },
                  { id: 'sow_disloyalty' as EspionageAction, label: 'Sow Disloyalty', cost: '$25M', desc: 'Drop rival loyalty' },
                  { id: 'flip_officer' as EspionageAction, label: 'Flip Officer', cost: '$55M', desc: 'Recruit defector' },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    disabled={!effectiveSpyId}
                    onClick={() => onDispatchSpy(effectiveSpyId, effectiveTarget, op.id)}
                    className="text-left p-2 bg-[#1A241E] border border-[#2E3830] hover:border-[#D98A2B] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[#EBA346] font-semibold flex items-center gap-1">
                        <Zap className="w-3 h-3" /> {op.label}
                      </span>
                      <span className="text-[#9BA599]">{op.cost}</span>
                    </div>
                    <div className="text-[10px] text-[#8B9689] mt-0.5">{op.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {(gameState.espionageReports ?? []).length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] text-[#8B9689]">RECENT FIELD REPORTS</div>
                {(gameState.espionageReports ?? []).slice(0, 5).map((r) => (
                  <div key={r.id} className="bg-[#131916] border border-[#232C25] px-2.5 py-2 text-[10.5px]">
                    <div className="font-mono text-[9.5px] flex justify-between">
                      <span className={r.success ? 'text-[#87D194]' : 'text-[#F07568]'}>
                        {r.success ? 'SUCCESS' : 'BLOWN'} · T{r.turn}
                      </span>
                      <span className="text-[#7D887C]">{FACTIONS[r.targetFactionId]?.shortName}</span>
                    </div>
                    <div className="text-[#C9CFC6] mt-0.5">{r.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
