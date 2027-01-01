import React, { useMemo, useState } from 'react';
import { X, Radio, Send, ShieldCheck, AlertTriangle } from 'lucide-react';
import { GameState, TheaterId } from '../game/types';
import { FACTIONS } from '../game/factions';
import { THEATERS } from '../game/theaters';
import {
  ALLY_REQUESTS,
  AllyRequestId,
  estimateAllyChance,
  getAllyCandidates,
  getAllyCooldown,
} from '../game/allyComms';

interface AllyCommsDrawerProps {
  gameState: GameState;
  activeTheaterId: TheaterId | null;
  onClose: () => void;
  onSendRequest: (allyId: string, reqId: AllyRequestId, theaterId: TheaterId) => void;
}

export const AllyCommsDrawer: React.FC<AllyCommsDrawerProps> = ({
  gameState,
  activeTheaterId,
  onClose,
  onSendRequest,
}) => {
  const fDef = FACTIONS[gameState.playerFactionId];
  const tid = activeTheaterId ?? fDef.homeTheaters[0] ?? 'ukraine';
  const th = THEATERS[tid];

  const candidates = useMemo(
    () => getAllyCandidates(gameState, gameState.playerFactionId),
    [gameState]
  );

  const [selectedAllyId, setSelectedAllyId] = useState<string>(candidates[0]?.id ?? '');
  const activeAlly = candidates.find((c) => c.id === selectedAllyId) ?? candidates[0] ?? null;

  return (
    <div className="fixed right-0 top-12 bottom-12 z-30 w-full max-w-md bg-[#111714]/97 border-l border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-5 py-3.5 border-b border-[#2E3830] flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-[#E8EDE5] leading-none flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#EBA346]" />
            Allies Radio Comms
          </h3>
          <div className="text-[10px] font-mono text-[#D98A2B] mt-1">
            {th.shortName.toUpperCase()} · REQUEST SUPPORT, AIRSTRIKES &amp; AID
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close allies radio drawer"
          className="p-1.5 text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {candidates.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <AlertTriangle className="w-8 h-8 text-[#D98A2B] mb-2" />
          <div className="text-sm font-semibold text-[#E8EDE5]">No friendly contacts reachable</div>
          <p className="text-xs text-[#9BA599] mt-1.5 max-w-xs leading-relaxed">
            Improve relations or sign alliances in Diplomacy to open direct radio support channels.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Channel selector */}
          <div>
            <div className="text-[10px] font-mono text-[#7D887C] uppercase tracking-wider mb-2">
              Select Friendly Frequency ({candidates.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {candidates.map((c) => {
                const isActive = activeAlly?.id === c.id;
                const statusColor =
                  c.status === 'allied'
                    ? 'text-[#87D194]'
                    : c.status === 'partner'
                      ? 'text-[#73C2FB]'
                      : 'text-[#C9CFC6]';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedAllyId(c.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#212C24] border-[#D98A2B] text-[#E8EDE5]'
                        : 'bg-[#151D18] border-[#29322B] text-[#B6BFB3] hover:border-[#3F4D42]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-4 shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="text-xs font-semibold truncate">{c.shortName}</span>
                    </div>
                    <span className={`text-[9.5px] font-mono uppercase shrink-0 ${statusColor}`}>
                      {c.status === 'allied' ? 'ALLY' : c.status === 'partner' ? 'PRTN' : `${c.score >= 0 ? '+' : ''}${c.score}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeAlly && (
            <>
              <div className="flex items-center justify-between px-3 py-2 bg-[#161F1A] border border-[#2A342C] text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#87D194]" />
                  <div>
                    <div className="font-semibold text-[#E8EDE5]">{activeAlly.name}</div>
                    <div className="text-[10px] font-mono text-[#8B9689] uppercase">
                      {activeAlly.status} · Trust {activeAlly.score >= 0 ? `+${activeAlly.score}` : activeAlly.score}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] font-mono text-[#D98A2B]">LIVE CH</div>
              </div>

              {/* Support Request Cards */}
              <div className="space-y-2.5">
                {ALLY_REQUESTS.map((req) => {
                  const est = estimateAllyChance(gameState, activeAlly.id, req.id);
                  const cd = getAllyCooldown(gameState, activeAlly.id, req.id);
                  const chanceColor =
                    est.chance >= 68
                      ? 'text-[#87D194]'
                      : est.chance >= 48
                        ? 'text-[#EBA346]'
                        : 'text-[#F09278]';

                  return (
                    <div
                      key={req.id}
                      className="bg-[#151D18] border border-[#2B352D] p-3 hover:border-[#3E4B40] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#E8EDE5]">{req.label}</div>
                          <p className="text-[11px] text-[#9BA599] mt-0.5 leading-snug">
                            {req.desc}
                          </p>
                        </div>
                        <div className={`font-mono text-sm font-bold shrink-0 ${chanceColor}`}>
                          {est.chance}%
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[9.5px]">
                        {est.factors.slice(1).map((f, idx) => (
                          <span
                            key={`${req.id}_${idx}`}
                            className={f.tone === 'good' ? 'text-[#87D194]' : 'text-[#F09278]'}
                          >
                            {f.label} {f.value > 0 ? `+${f.value}` : f.value}%
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={cd > 0}
                        onClick={() => onSendRequest(activeAlly.id, req.id, tid)}
                        className="mt-2.5 w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold bg-[#223428] border border-[#446B50] text-[#D7F0DC] hover:bg-[#2C4434] hover:border-[#87D194] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {cd > 0 ? `Available in ${cd} turn${cd === 1 ? '' : 's'}` : `Transmit Request to ${activeAlly.shortName} · −4 goodwill`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
