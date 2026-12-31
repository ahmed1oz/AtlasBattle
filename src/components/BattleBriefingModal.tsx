import React from 'react';
import { Swords, Shield, Zap, X, Crosshair } from 'lucide-react';
import { GameState, TerrainType, TheaterId } from '../game/types';
import { FACTIONS } from '../game/factions';
import { WEAPONS } from '../game/weapons';
import { getCommander } from '../game/commanders';
import { getFactionDoctrine } from '../game/doctrineSupport';
import { BattleEngagementInfo, previewUnitParticipants } from '../game/streetBattleEngine';
import { formatClockTime, getTimeOfDay, getTimeOfDayLabel, getWeatherLabel } from '../game/logistics';
import { getCouncilBonuses } from '../game/officers';

interface BattleBriefingModalProps {
  gameState: GameState;
  engagement: BattleEngagementInfo;
  onFightLive: () => void;
  onQuickResolve: () => void;
  onCancel?: () => void;
}

export const BattleBriefingModal: React.FC<BattleBriefingModalProps> = ({
  gameState,
  engagement,
  onFightLive,
  onQuickResolve,
  onCancel,
}) => {
  const pDef = FACTIONS[engagement.playerFactionId];
  const eDef = FACTIONS[engagement.enemyFactionId];
  const pCmdr = getCommander(engagement.playerFactionId);
  const eCmdr = getCommander(engagement.enemyFactionId);
  const doc = getFactionDoctrine(engagement.playerFactionId);
  const isGuerrilla = doc === 'resistance_guerrilla' || doc === 'hybrid_proxy';

  const simHours = gameState.simTimeHours ?? 10;
  const tod = getTimeOfDay(simHours);
  const weather = gameState.weather ?? 'clear';
  const council = getCouncilBonuses(gameState, engagement.playerFactionId);
  const pOfficer = (gameState.officers ?? []).find(
    (o) => o.factionId === engagement.playerFactionId && o.councilSeat === 'commander'
  );

  const pUnits = gameState.units.filter((u) => engagement.playerUnitIds.includes(u.id));
  const eUnits = gameState.units.filter((u) => engagement.enemyUnitIds.includes(u.id));

  const pDetails = pUnits.map((u) => {
    const w = WEAPONS[u.weaponId];
    const fDef = FACTIONS[u.factionId];
    const info = previewUnitParticipants(u.strength, w?.category ?? 'infantry', Boolean(fDef?.isNonState));
    return { u, w, ...info };
  });
  const eDetails = eUnits.map((u) => {
    const w = WEAPONS[u.weaponId];
    const fDef = FACTIONS[u.factionId];
    const info = previewUnitParticipants(u.strength, w?.category ?? 'infantry', Boolean(fDef?.isNonState));
    return { u, w, ...info };
  });

  const pTotal = pDetails.reduce((acc, x) => acc + x.total, 0);
  const eTotal = eDetails.reduce((acc, x) => acc + x.total, 0);
  const avgSupply = pUnits.length > 0 ? Math.round(pUnits.reduce((a, u) => a + u.supply, 0) / pUnits.length) : 80;

  return (
    <div className="fixed inset-0 z-50 bg-black/72 flex items-center justify-center p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-[#101613] border border-[#D98A2B]/80 shadow-2xl overflow-hidden">
        {/* Top Engagement Banner */}
        <div className="px-5 py-3 bg-[#161F1A] border-b border-[#2E3830] flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] tracking-widest text-[#EBA346]">
              {engagement.initiatedBy === 'enemy' ? 'INCOMING ENEMY ASSAULT' : 'TACTICAL ENGAGEMENT'} · {engagement.terrain.toUpperCase()} · {formatClockTime(simHours)} {getTimeOfDayLabel(tod)} · {getWeatherLabel(weather)}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#E8EDE5] leading-tight">
              {engagement.areaName}
            </h2>
            <div className="font-mono text-[9.5px] text-[#9BA599] mt-0.5">
              SUPPLY {avgSupply}% · COUNCIL HIT +{council.hitBonus}% · MORALE +{council.moraleBonus}%
              {pOfficer && ` · ${pOfficer.mood.toUpperCase()} (${pOfficer.loyalty}% LOYAL)`}
            </div>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel engagement"
              className="text-[#8B9689] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Commander Face-Off (Total War: 3K Style) */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 p-5 items-stretch">
          {/* Player Commander */}
          <div className="bg-[#141D18] border border-[#2E3E33] p-3 flex flex-col">
            <div className="flex items-center gap-3">
              <img
                src={pCmdr.portraitUrl}
                alt={pCmdr.name}
                className="w-20 h-20 object-cover border-2 border-[#EBA346]/70 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-mono text-[9.5px] text-[#EBA346] uppercase truncate">{pDef.shortName}</div>
                <div className="font-display text-lg font-bold text-[#E8EDE5] leading-tight truncate">
                  {pCmdr.name}
                </div>
                <div className="text-[10.5px] text-[#9BA599] truncate">{pCmdr.rank}</div>
                <div className="mt-1 inline-block px-1.5 py-0.5 bg-[#263329] font-mono text-[9px] text-[#87D194]">
                  {pCmdr.trait}
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] italic text-[#C9CFC6] border-l-2 border-[#EBA346]/50 pl-2">
              “{engagement.initiatedBy === 'enemy' && isGuerrilla ? pCmdr.quips.prep : pCmdr.quips.engage}”
            </p>
            <div className="mt-3 pt-2 border-t border-[#242F27] space-y-1">
              <div className="font-mono text-[10px] text-[#87D194]">
                PARTICIPATING: {pTotal} FIGHTER{pTotal === 1 ? '' : 'S'}/VEHICLE{pTotal === 1 ? '' : 'S'}
              </div>
              {pDetails.map(({ u, w, label }) => (
                <div key={u.id} className="text-[11px] text-[#E8EDE5] flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{w?.shortName ?? u.name} ({u.strength}%)</span>
                  <span className="font-mono text-[10px] text-[#9BA599] shrink-0">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* VS Divider */}
          <div className="flex md:flex-col items-center justify-center gap-1 px-1">
            <div className="w-px h-full bg-[#2E3830] hidden md:block" />
            <div className="font-display text-2xl font-bold text-[#EBA346] py-1">VS</div>
            <div className="w-px h-full bg-[#2E3830] hidden md:block" />
          </div>

          {/* Enemy Commander */}
          <div className="bg-[#1B1514] border border-[#4A2E2B] p-3 flex flex-col">
            <div className="flex items-center gap-3">
              <img
                src={eCmdr.portraitUrl}
                alt={eCmdr.name}
                className="w-20 h-20 object-cover border-2 border-[#E86153]/70 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-mono text-[9.5px] text-[#F07568] uppercase truncate">{eDef.shortName}</div>
                <div className="font-display text-lg font-bold text-[#E8EDE5] leading-tight truncate">
                  {eCmdr.name}
                </div>
                <div className="text-[10.5px] text-[#B39E9B] truncate">{eCmdr.rank}</div>
                <div className="mt-1 inline-block px-1.5 py-0.5 bg-[#33201E] font-mono text-[9px] text-[#F09278]">
                  {eCmdr.trait}
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] italic text-[#D9C7C5] border-l-2 border-[#E86153]/50 pl-2">
              “{eCmdr.quips.engage}”
            </p>
            <div className="mt-3 pt-2 border-t border-[#362523] space-y-1">
              <div className="font-mono text-[10px] text-[#F07568]">
                OPPOSING: {eTotal} FIGHTER{eTotal === 1 ? '' : 'S'}/VEHICLE{eTotal === 1 ? '' : 'S'}
              </div>
              {eDetails.map(({ u, w, label }) => (
                <div key={u.id} className="text-[11px] text-[#E8EDE5] flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{w?.shortName ?? u.name} ({u.strength}%)</span>
                  <span className="font-mono text-[10px] text-[#B39E9B] shrink-0">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Doctrine Objective Hint */}
        <div className="mx-5 mb-4 px-3 py-2 bg-[#161E19] border border-[#2E3830] flex items-center gap-2 text-[11px] text-[#C9CFC6]">
          {isGuerrilla ? (
            <>
              <Crosshair className="w-4 h-4 text-[#EBA346] shrink-0" />
              <span>
                <strong className="text-[#EBA346]">Guerrilla Ambush Mode:</strong> Place 3 buried IEDs, hide fighters inside houses, use tunnel shafts to flank, break enemy morale, or <strong className="text-[#87D194]">Exfiltrate</strong> after inflicting heavy losses.
              </span>
            </>
          ) : (
            <>
              <Shield className="w-4 h-4 text-[#6FB8F0] shrink-0" />
              <span>
                <strong className="text-[#6FB8F0]">Combined-Arms Objective:</strong> Clear hostile defenders, shatter their morale, or capture all 3 sector checkpoints. Only the units listed above take casualties.
              </span>
            </>
          )}
        </div>

        {/* Action Buttons */}
        <div className="px-5 py-3.5 bg-[#0C110F] border-t border-[#2E3830] flex items-center justify-between gap-3">
          <div className="text-[10.5px] font-mono text-[#7D887C]">
            No other map units will be pulled in.
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onQuickResolve}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#1A231C] border border-[#3B473D] text-xs font-medium text-[#E8EDE5] hover:border-[#D98A2B] cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-[#EBA346]" />
              Quick Resolve (Roll)
            </button>
            <button
              type="button"
              onClick={onFightLive}
              className="flex items-center gap-1.5 px-5 py-2 bg-[#D98A2B] text-[#0C1211] font-bold text-xs hover:bg-[#EBA346] cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              Fight Live Battle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export type PendingEngagementState = {
  engagement: BattleEngagementInfo;
  theaterId: TheaterId;
  terrain: TerrainType;
};
