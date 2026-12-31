import React, { useMemo, useState } from 'react';
import { ChevronRight, Play, Search, Trash2, FolderOpen } from 'lucide-react';
import { FactionCategory, FactionId, HudPreset, SaveSlotMeta, TurnCadence } from '../game/types';
import { FACTIONS, FACTION_LIST } from '../game/factions';
import { WEAPONS } from '../game/weapons';
import { getYearBookmark } from '../game/scenarios';
import { THEATERS } from '../game/theaters';

interface TitleOverlayProps {
  saves: SaveSlotMeta[];
  onNewCampaign: () => void;
  onQuickSkirmish: (year: number, factionId: FactionId) => void;
  onLoadSave: (slotId: string) => void;
  onDeleteSave: (slotId: string) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  saves,
  onNewCampaign,
  onQuickSkirmish,
  onLoadSave,
  onDeleteSave,
}) => {
  const [showSaves, setShowSaves] = useState(false);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Top gradient scrim */}
      <div className="h-28 bg-gradient-to-b from-[#090E0D]/85 via-[#090E0D]/40 to-transparent" />

      {/* Center-left authoritative title lockup */}
      <div className="px-10 md:px-16 pb-12 max-w-2xl pointer-events-auto">
        <div className="text-xs font-mono tracking-[0.22em] text-[#D98A2B] mb-2">
          2014 – 2026 · GLOBAL THEATER SIMULATION
        </div>
        <h1 className="font-display text-6xl md:text-7xl font-bold tracking-tight text-[#E8EDE5] leading-[0.95] text-balance">
          Frontline Atlas
        </h1>
        <p className="mt-4 text-sm md:text-base text-[#B6BFB3] leading-relaxed max-w-lg">
          Real-scale geopolitical warfare and continuous tactical combat across 30 nations and armed groups. Road supply lines, destructible bridges, Go-Code ambushes, weather, night ops, and living command staff loyalty.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onNewCampaign}
            className="flex items-center gap-2 px-6 py-3 bg-[#D98A2B] text-[#0C1211] font-semibold text-sm hover:bg-[#EBA346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            New Campaign
          </button>

          {saves.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSaves((v) => !v)}
              className="flex items-center gap-2 px-5 py-3 bg-[#131916]/90 border border-[#3B473D] text-[#D4DAD1] text-sm font-medium hover:border-[#D98A2B] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              Load Save ({saves.length})
            </button>
          )}
        </div>

        {/* Saved games inline list */}
        {showSaves && saves.length > 0 && (
          <div className="mt-4 bg-[#111714]/95 border border-[#2E3830] max-w-md divide-y divide-[#232C25]">
            {saves.map((s) => (
              <div key={s.slotId} className="flex items-center justify-between px-4 py-2.5 gap-3">
                <button
                  type="button"
                  onClick={() => onLoadSave(s.slotId)}
                  className="text-left flex-1 min-w-0 hover:text-[#EBA346] transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium text-[#E1E6DE] truncate">{s.name}</div>
                  <div className="text-xs font-mono text-[#8B9689]">
                    {FACTIONS[s.playerFactionId]?.name ?? s.playerFactionId} · {s.dateLabel} · T{s.turn}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSave(s.slotId)}
                  aria-label={`Delete save ${s.name}`}
                  className="p-1.5 text-[#7F8A7E] hover:text-[#DC7068] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Quick-jump iconic scenarios */}
        <div className="mt-8 pt-5 border-t border-[#2E3830]/75">
          <div className="text-[11px] font-mono text-[#8B9689] tracking-wider mb-2.5">
            Direct Deployment Scenarios
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: '2026 Gaza War (IDF)', year: 2026, faction: 'isr' as FactionId },
              { label: '2026 Gaza (Hamas)', year: 2026, faction: 'hmas' as FactionId },
              { label: '2026 Ukraine', year: 2026, faction: 'ukr' as FactionId },
              { label: '2026 Iran War', year: 2026, faction: 'usa' as FactionId },
              { label: '2025 Sahel / Mali', year: 2025, faction: 'mli' as FactionId },
              { label: '2026 Venezuela', year: 2026, faction: 'ven' as FactionId },
            ].map((sc) => (
              <button
                key={sc.label}
                type="button"
                onClick={() => onQuickSkirmish(sc.year, sc.faction)}
                className="px-3 py-1.5 text-xs bg-[#131916]/85 border border-[#2E3830] text-[#C9CFC6] hover:border-[#D98A2B] hover:text-[#EBA346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom scrim */}
      <div className="h-14 bg-gradient-to-t from-[#090E0D]/80 to-transparent" />
    </div>
  );
};

interface CampaignSetupProps {
  year: number;
  selectedFactionId: FactionId;
  cadence: TurnCadence;
  hudPreset: HudPreset;
  difficulty: 'standard' | 'hard' | 'realism';
  onYearChange: (year: number) => void;
  onFactionChange: (fid: FactionId) => void;
  onCadenceChange: (c: TurnCadence) => void;
  onHudPresetChange: (h: HudPreset) => void;
  onDifficultyChange: (d: 'standard' | 'hard' | 'realism') => void;
  onFocusTheater: (theaterId: string) => void;
  onStart: () => void;
  onBack: () => void;
}

export const CampaignSetup: React.FC<CampaignSetupProps> = ({
  year,
  selectedFactionId,
  cadence,
  hudPreset,
  difficulty,
  onYearChange,
  onFactionChange,
  onCadenceChange,
  onHudPresetChange,
  onDifficultyChange,
  onFocusTheater,
  onStart,
  onBack,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | FactionCategory>('all');
  const [search, setSearch] = useState('');

  const bookmark = useMemo(() => getYearBookmark(year), [year]);
  const selected = FACTIONS[selectedFactionId];

  const filteredFactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FACTION_LIST.filter((f) => {
      if (catFilter !== 'all' && f.category !== catFilter) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.doctrine.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catFilter, search]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#0C1211]/65 backdrop-blur-[2px]">
      {/* Top Year Timeline Scrubber */}
      <header className="bg-[#111714]/95 border-b border-[#2E3830] px-6 py-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-mono text-[#8B9689] hover:text-[#EBA346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back
            </button>
            <span className="text-[#2E3830]">|</span>
            <h2 className="font-display text-2xl font-bold text-[#E8EDE5] tracking-tight whitespace-nowrap">
              Campaign Setup
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs font-mono text-[#8B9689] hidden md:inline">
              {selected.name} · {year} · Oil ${bookmark.oilPriceBase}/bbl
            </span>
            <button
              type="button"
              onClick={onStart}
              className="flex items-center gap-2 px-5 py-2 bg-[#D98A2B] text-[#0C1211] font-semibold text-sm hover:bg-[#EBA346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Campaign
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive 2014–2026 Timeline */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-[#8B9689]">
            <span>Historical Phase Year</span>
            <span className="text-[#EBA346] font-semibold">{year} — {bookmark.headline}</span>
          </div>
          <input
            type="range"
            min={2014}
            max={2026}
            step={1}
            value={year}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="timeline-scrubber w-full"
            aria-label="Select starting year from 2014 to 2026"
          />
          <div className="flex justify-between text-[10px] font-mono text-[#6F7B6E]">
            {Array.from({ length: 13 }, (_, i) => 2014 + i).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onYearChange(yr)}
                className={`px-1 transition-colors cursor-pointer ${
                  yr === year ? 'text-[#EBA346] font-semibold' : 'hover:text-[#D4DAD1]'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: 30-Faction Roster */}
        <aside className="lg:col-span-5 bg-[#111714]/94 border-r border-[#2E3830] flex flex-col min-h-0">
          <div className="p-4 border-b border-[#232C25] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-semibold text-[#E1E6DE]">
                Select Nation or Armed Group (30)
              </span>
              <span className="text-xs font-mono text-[#8B9689]">
                {filteredFactions.length} shown
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#758074] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search nation, resistance group, or doctrine..."
                className="w-full bg-[#0C1211] border border-[#2E3830] pl-8 pr-3 py-1.5 text-xs text-[#E1E6DE] placeholder-[#5F6A5E] focus:outline-none focus:border-[#D98A2B]"
              />
            </div>

            <div className="flex items-center gap-1 bg-[#0C1211] p-1 border border-[#232C25]">
              {[
                { id: 'all', label: 'All (30)' },
                { id: 'major', label: 'Major Powers' },
                { id: 'regional', label: 'Regional States' },
                { id: 'armed_group', label: 'Armed Groups' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCatFilter(t.id as 'all' | FactionCategory)}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    catFilter === t.id
                      ? 'bg-[#263028] text-[#EBA346]'
                      : 'text-[#8B9689] hover:text-[#D4DAD1]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#1E2620]">
            {filteredFactions.map((f) => {
              const active = f.id === selectedFactionId;
              const activeWar = bookmark.conflicts.some(
                (c) => c.belligerentsA.includes(f.id) || c.belligerentsB.includes(f.id)
              );
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onFactionChange(f.id)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active ? 'bg-[#1D261F]' : 'hover:bg-[#161D18]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3 h-7 shrink-0"
                      style={{ backgroundColor: f.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-semibold truncate ${active ? 'text-[#EBA346]' : 'text-[#DCE2D8]'}`}>
                          {f.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8B9689] truncate">
                        {f.category === 'armed_group' ? 'Armed Group' : f.category === 'major' ? 'Major Power' : 'State'} · {f.doctrine}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[11px]">
                    <div className="text-[#C9CFC6]">${f.baseTreasury}M</div>
                    <div className={activeWar ? 'text-[#DC7068]' : 'text-[#6F7B6E]'}>
                      {activeWar ? 'At War' : f.shortName}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Selected Faction Dossier + Active Conflicts in Year */}
        <section className="lg:col-span-7 flex flex-col justify-between p-6 overflow-y-auto bg-gradient-to-l from-[#0E1412]/92 via-[#0E1412]/78 to-[#0E1412]/65">
          <div className="space-y-6">
            {/* Faction Profile */}
            <div className="pb-5 border-b border-[#2E3830]">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[#D98A2B] mb-1">
                    {selected.category === 'armed_group' ? 'Non-State / Resistance Movement' : selected.category === 'major' ? 'Major Power' : 'Regional State'} · {selected.capital.name}
                  </div>
                  <h3 className="font-display text-4xl font-bold text-[#E8EDE5] leading-none">
                    {selected.name}
                  </h3>
                </div>
                <div className="text-xs font-mono text-[#8B9689]">
                  {selected.doctrine}
                </div>
              </div>
              <p className="mt-3 text-sm text-[#B6BFB3] leading-relaxed max-w-2xl">
                {selected.description}
              </p>

              {/* Key Stats Row */}
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
                <div>
                  <div className="text-[11px] text-[#7D887C]">Treasury</div>
                  <div className="text-lg font-semibold text-[#E8EDE5]">${selected.baseTreasury}M</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D887C]">Manpower</div>
                  <div className="text-lg font-semibold text-[#E8EDE5]">{selected.baseManpower}k</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D887C]">Oil Output</div>
                  <div className="text-lg font-semibold text-[#E8EDE5]">{selected.baseOilOutput} /turn</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D887C]">Stability</div>
                  <div className="text-lg font-semibold text-[#E8EDE5]">{selected.stability}%</div>
                </div>
              </div>

              {/* Signature Real-World Inventory */}
              <div className="mt-5">
                <div className="text-[11px] font-mono text-[#7D887C] mb-2">
                  Signature Military Inventory ({year})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                  {selected.signatureWeapons
                    .map((wid) => WEAPONS[wid])
                    .filter((w) => w && w.introYear <= year)
                    .slice(0, 6)
                    .map((w) => (
                      <div key={w.id} className="flex items-baseline justify-between gap-2 py-1 border-b border-[#232C25]">
                        <span className="text-[#DCE2D8] font-medium truncate">{w.name}</span>
                        <span className="font-mono text-[10px] text-[#8B9689] shrink-0">RNG {w.range} · ${w.cost}M</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* Active Wars in Selected Year */}
            <div>
              <div className="text-xs font-mono text-[#D98A2B] mb-2">
                Active Conflict Phases in {year}
              </div>
              <p className="text-xs text-[#9FA99D] mb-4 max-w-2xl leading-relaxed">
                {bookmark.summary}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {bookmark.conflicts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onFocusTheater(c.theaterId)}
                    className="text-left p-3 bg-[#131A16]/90 border border-[#2E3830] hover:border-[#D98A2B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-base font-semibold text-[#E8EDE5]">{c.name}</span>
                      <span className="text-[10px] font-mono text-[#8B9689] shrink-0">
                        {THEATERS[c.theaterId]?.shortName}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#D98A2B] mt-0.5">{c.phaseLabel}</div>
                    <p className="text-[11px] text-[#9BA599] mt-1.5 leading-snug">{c.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Rules Options */}
          <div className="pt-5 mt-6 border-t border-[#2E3830] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#8B9689] font-mono text-[10px]">PACING</span>
                <div className="flex bg-[#0C1211] border border-[#2E3830]">
                  {([
                    { id: 'daily_rt', label: 'Day Clock' },
                    { id: 'weekly', label: 'Weekly' },
                    { id: 'biweekly', label: 'Biweekly' },
                    { id: 'monthly', label: 'Monthly' },
                  ] as Array<{ id: TurnCadence; label: string }>).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onCadenceChange(c.id)}
                      className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                        cadence === c.id ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#8B9689] font-mono text-[10px]">HUD</span>
                <div className="flex bg-[#0C1211] border border-[#2E3830]">
                  {([
                    { id: 'war_room_dock', label: 'Dock' },
                    { id: 'total_war_deck', label: 'Total War' },
                    { id: 'tactical_tablet', label: 'Tablet' },
                  ] as Array<{ id: HudPreset; label: string }>).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onHudPresetChange(h.id)}
                      className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                        hudPreset === h.id ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#8B9689] font-mono text-[10px]">DIFFICULTY</span>
                <div className="flex bg-[#0C1211] border border-[#2E3830]">
                  {(['standard', 'hard', 'realism'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onDifficultyChange(d)}
                      className={`px-2.5 py-1 text-xs capitalize cursor-pointer ${
                        difficulty === d ? 'bg-[#263028] text-[#EBA346]' : 'text-[#8B9689] hover:text-white'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
