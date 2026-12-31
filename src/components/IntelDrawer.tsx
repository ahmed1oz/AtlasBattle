import React, { useState } from 'react';
import { X, Save, Trash2 } from 'lucide-react';
import { GameState, SaveSlotMeta, TheaterId } from '../game/types';
import { THEATERS } from '../game/theaters';

interface IntelDrawerProps {
  gameState: GameState;
  saves: SaveSlotMeta[];
  onClose: () => void;
  onFocusTheater: (theaterId: TheaterId) => void;
  onSaveGame: (name: string) => void;
  onLoadSave: (slotId: string) => void;
  onDeleteSave: (slotId: string) => void;
}

export const IntelDrawer: React.FC<IntelDrawerProps> = ({
  gameState,
  saves,
  onClose,
  onFocusTheater,
  onSaveGame,
  onLoadSave,
  onDeleteSave,
}) => {
  const [tab, setTab] = useState<'log' | 'conflicts' | 'saves'>('log');
  const [saveName, setSaveName] = useState('');

  return (
    <div className="fixed right-0 top-12 bottom-12 z-30 w-full max-w-lg bg-[#111714]/96 border-l border-[#2E3830] flex flex-col shadow-2xl">
      <div className="px-5 py-3.5 border-b border-[#2E3830] flex items-center justify-between">
        <h3 className="font-display text-xl font-bold text-[#E8EDE5]">
          Operations Log & Saves
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close intel panel"
          className="p-1.5 text-[#8B9689] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 py-2 border-b border-[#232C25] flex items-center gap-1">
        {[
          { id: 'log', label: `Operations Log (${gameState.logs.length})` },
          { id: 'conflicts', label: `Active Wars (${gameState.activeConflicts.length})` },
          { id: 'saves', label: `Saves (${saves.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as 'log' | 'conflicts' | 'saves')}
            className={`px-3 py-1 text-xs whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === 'log' && (
          <div className="divide-y divide-[#1E2620]">
            {gameState.logs.map((entry) => (
              <div key={entry.id} className="px-5 py-3 hover:bg-[#161D18]">
                <div className="flex items-center justify-between text-[10px] font-mono text-[#7D887C]">
                  <span>
                    {entry.dateLabel} · T{entry.turn} · {entry.category.toUpperCase()}
                  </span>
                  {entry.theaterId && (
                    <button
                      type="button"
                      onClick={() => onFocusTheater(entry.theaterId!)}
                      className="text-[#D98A2B] hover:underline cursor-pointer"
                    >
                      {THEATERS[entry.theaterId]?.shortName}
                    </button>
                  )}
                </div>
                <div className="text-xs font-semibold text-[#E8EDE5] mt-1">{entry.title}</div>
                <div className="text-[11px] text-[#9BA599] mt-0.5 leading-snug">{entry.detail}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'conflicts' && (
          <div className="p-4 space-y-3">
            {gameState.activeConflicts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onFocusTheater(c.theaterId)}
                className="w-full text-left p-3.5 bg-[#151C18] border border-[#2E3830] hover:border-[#D98A2B] cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-[#E8EDE5]">{c.name}</span>
                  <span className="text-[10px] font-mono text-[#8B9689]">{THEATERS[c.theaterId]?.shortName}</span>
                </div>
                <div className="text-[11px] font-mono text-[#D98A2B] mt-0.5">{c.phaseLabel}</div>
                <p className="text-[11px] text-[#9BA599] mt-1.5 leading-snug">{c.summary}</p>
              </button>
            ))}
          </div>
        )}

        {tab === 'saves' && (
          <div className="p-5 space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Save slot name (optional)"
                className="flex-1 bg-[#0C1211] border border-[#2E3830] px-3 py-1.5 text-xs text-[#E8EDE5] placeholder-[#5F6A5E] focus:outline-none focus:border-[#D98A2B]"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveGame(saveName.trim());
                  setSaveName('');
                }}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-[#D98A2B] text-[#0C1211] text-xs font-semibold hover:bg-[#EBA346] cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>

            {saves.length === 0 ? (
              <div className="text-xs text-[#7D887C] py-6 text-center">No saved campaigns yet.</div>
            ) : (
              <div className="divide-y divide-[#232C25] border border-[#2E3830]">
                {saves.map((s) => (
                  <div key={s.slotId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onLoadSave(s.slotId)}
                      className="text-left flex-1 min-w-0 hover:text-[#EBA346] cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#E8EDE5] truncate">{s.name}</div>
                      <div className="text-[10px] font-mono text-[#7D887C]">
                        {s.dateLabel} · Turn {s.turn}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSave(s.slotId)}
                      aria-label={`Delete ${s.name}`}
                      className="p-1.5 text-[#7D887C] hover:text-[#DC7068] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
