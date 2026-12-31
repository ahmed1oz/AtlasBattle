/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  Layers,
  Minus,
  Plus,
  Shield,
  Volume2,
  VolumeX,
  Wrench,
  BookOpen,
  DollarSign,
  Scale,
  X,
  Home,
  Radar,
  Radio,
  Swords,
} from 'lucide-react';
import {
  AppScreen,
  FactionId,
  GameState,
  MapLayer,
  OperationId,
  RollCheckResult,
  SaveSlotMeta,
  TerrainType,
  TheaterId,
  TurnCadence,
  Unit,
  VisualEffect,
} from './game/types';
import { FACTIONS } from './game/factions';
import { WEAPONS } from './game/weapons';
import { THEATER_LIST, THEATERS } from './game/theaters';
import { createInitialGameState, formatDateLabel } from './game/scenarios';
import {
  deleteSaveSlot,
  fortifyUnitHex,
  listSaveSlots,
  loadGameFromSlot,
  performDiplomacyAction,
  procureWeaponUnit,
  recomputeSupply,
  resupplyReinforceUnit,
  saveGameToSlot,
  toggleChokepoint,
} from './game/engine';
import {
  advanceTurnContinuous,
  attackUnitFree,
  canUnitFireAt,
  moveUnitFree,
  seedInitialTactics,
} from './game/continuousEngine';
import { executeTacticalOperation } from './game/tacticsEngine';
import { tacticalAudio } from './game/audio';
import { preloadGameAssets } from './game/assets';
import { AllyRequestId, sendAllyRequest } from './game/allyComms';
import { getCommander } from './game/commanders';
import {
  BattleEngagementInfo,
  StreetBattleState,
  createStreetBattle,
  previewUnitParticipants,
} from './game/streetBattleEngine';
import { WarRoomCanvas, WarRoomHoverInfo, ZoomAction } from './components/WarRoomCanvas';
import { StreetBattleCanvas } from './components/StreetBattleCanvas';
import { BattleBriefingModal } from './components/BattleBriefingModal';
import { CampaignSetup, TitleOverlay } from './components/TitleAndSetup';
import { EconomyDrawer } from './components/EconomyDrawer';
import { DiplomacyDrawer } from './components/DiplomacyDrawer';
import { IntelDrawer } from './components/IntelDrawer';
import { OpsDrawer } from './components/OpsDrawer';
import { AllyCommsDrawer } from './components/AllyCommsDrawer';
import { TacticalRollModal } from './components/TacticalRollModal';

type OpenDrawer = 'none' | 'ops' | 'allies' | 'economy' | 'diplomacy' | 'intel';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('TITLE');
  const [setupYear, setSetupYear] = useState<number>(2026);
  const [setupFactionId, setSetupFactionId] = useState<FactionId>('ukr');
  const [setupCadence, setSetupCadence] = useState<TurnCadence>('biweekly');
  const [setupDifficulty, setSetupDifficulty] = useState<'standard' | 'hard' | 'realism'>('standard');

  const [gameState, setGameState] = useState<GameState>(() => {
    const s = createInitialGameState(2026, 'ukr', 'biweekly', 'standard');
    recomputeSupply(s);
    seedInitialTactics(s);
    return s;
  });

  const [mapLayer, setMapLayer] = useState<MapLayer>('political');
  const [drawer, setDrawer] = useState<OpenDrawer>('none');
  const [zoomAction, setZoomAction] = useState<ZoomAction | null>(null);
  const [hoverInfo, setHoverInfo] = useState<WarRoomHoverInfo | null>(null);
  const [rollCheck, setRollCheck] = useState<RollCheckResult | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showTurnSummary, setShowTurnSummary] = useState<boolean>(false);
  const [activeBattle, setActiveBattle] = useState<StreetBattleState | null>(null);
  const [pendingEngagement, setPendingEngagement] = useState<BattleEngagementInfo | null>(null);
  const [saves, setSaves] = useState<SaveSlotMeta[]>(() => listSaveSlots());

  const handleDismissRoll = useCallback(() => setRollCheck(null), []);

  useEffect(() => {
    preloadGameAssets();
    tacticalAudio.preload();
  }, []);

  const effectsRef = useRef<VisualEffect[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const jumpToTheater = useCallback((theaterId: TheaterId) => {
    const th = THEATERS[theaterId];
    if (!th) return;
    tacticalAudio.playClick();
    setGameState((prev) => ({
      ...prev,
      activeTheaterId: theaterId,
      selectedUnitId: prev.units.find((u) => u.theaterId === theaterId && u.factionId === prev.playerFactionId)?.id ?? null,
    }));
  }, []);

  const jumpToGlobal = useCallback(() => {
    tacticalAudio.playClick();
    setGameState((prev) => ({ ...prev, activeTheaterId: null }));
  }, []);

  // Live preview map updates while scrubbing 2014-2026 in Setup
  useEffect(() => {
    if (screen !== 'SETUP') return;
    const preview = createInitialGameState(setupYear, setupFactionId, setupCadence, setupDifficulty);
    recomputeSupply(preview);
    setGameState(preview);
  }, [screen, setupYear, setupFactionId, setupCadence, setupDifficulty]);

  const handleStartCampaign = useCallback(
    (year = setupYear, factionId = setupFactionId, cadence = setupCadence, diff = setupDifficulty) => {
      tacticalAudio.playTurnAdvance();
      const fresh = createInitialGameState(year, factionId, cadence, diff);
      recomputeSupply(fresh);
      seedInitialTactics(fresh);
      const firstUnit = fresh.units.find((u) => u.factionId === factionId);
      const home = firstUnit?.theaterId ?? FACTIONS[factionId].homeTheaters[0] ?? 'ukraine';
      fresh.selectedUnitId = firstUnit?.id ?? null;
      fresh.activeTheaterId = home;
      setGameState(fresh);
      setRollCheck(null);
      setDrawer('none');
      setShowTurnSummary(false);
      setScreen('PLAYING');
      showToast(`${THEATERS[home].shortName} loaded — hover enemies for odds, flank or run Recon Ops!`);
    },
    [setupYear, setupFactionId, setupCadence, setupDifficulty, showToast]
  );

  const handleQuickSkirmish = useCallback(
    (year: number, factionId: FactionId) => {
      setSetupYear(year);
      setSetupFactionId(factionId);
      handleStartCampaign(year, factionId, 'biweekly', 'standard');
    },
    [handleStartCampaign]
  );

  const handleLoadSave = useCallback(
    (slotId: string) => {
      const loaded = loadGameFromSlot(slotId);
      if (!loaded) {
        showToast('Failed to load save slot.');
        return;
      }
      tacticalAudio.playTurnAdvance();
      seedInitialTactics(loaded);
      setGameState(loaded);
      setRollCheck(null);
      setDrawer('none');
      setScreen('PLAYING');
      showToast(`Loaded ${loaded.saveSlotName ?? 'campaign save'}`);
    },
    [showToast]
  );

  const handleSaveGame = useCallback(
    (customName?: string) => {
      const slotId = `slot_${gameState.playerFactionId}_${gameState.startYear}`;
      const meta = saveGameToSlot(gameState, slotId, customName || undefined);
      if (meta) {
        setSaves(listSaveSlots());
        tacticalAudio.playClick();
        showToast(`Saved: ${meta.name}`);
      } else {
        showToast('Storage quota reached — delete an older save.');
      }
    },
    [gameState, showToast]
  );

  const handleDeleteSave = useCallback((slotId: string) => {
    deleteSaveSlot(slotId);
    setSaves(listSaveSlots());
  }, []);

  // Continuous free-form battlefield click (no hex grid!)
  const handleFreeMapClick = useCallback(
    (lon: number, lat: number, clickedUnit: Unit | null) => {
      if (screen !== 'PLAYING') return;

      setGameState((prev) => {
        const selUnit = prev.selectedUnitId ? prev.units.find((u) => u.id === prev.selectedUnitId) : undefined;

        if (selUnit && selUnit.factionId === prev.playerFactionId) {
          if (clickedUnit && clickedUnit.id !== selUnit.id && canUnitFireAt(prev, selUnit, clickedUnit)) {
            const th = THEATERS[selUnit.theaterId];
            const ulon = selUnit.lon ?? th.centerLon;
            const ulat = selUnit.lat ?? th.centerLat;
            let bestLm = th.landmarks.find((l) => l.terrain !== 'water') ?? th.landmarks[0];
            let bestD = Infinity;
            for (const lm of th.landmarks) {
              if (lm.terrain === 'water') continue;
              const d = Math.hypot(lm.lon - ulon, lm.lat - ulat);
              if (d < bestD) {
                bestD = d;
                bestLm = lm;
              }
            }
            tacticalAudio.playRadioSquelch();
            setDrawer('none');
            setPendingEngagement({
              areaName: bestLm?.name ?? th.shortName,
              theaterId: selUnit.theaterId,
              terrain: bestLm?.terrain ?? 'urban',
              playerUnitIds: [selUnit.id],
              enemyUnitIds: [clickedUnit.id],
              playerFactionId: selUnit.factionId,
              enemyFactionId: clickedUnit.factionId,
              initiatedBy: 'player',
            });
            return prev;
          }

          if (clickedUnit) {
            tacticalAudio.playClick();
            return { ...prev, selectedUnitId: clickedUnit.id };
          }

          const clone: GameState = {
            ...prev,
            hexes: Object.fromEntries(Object.entries(prev.hexes).map(([k, v]) => [k, { ...v }])),
            units: prev.units.map((u) => ({ ...u })),
            factions: { ...prev.factions },
            logs: [...prev.logs],
          };
          const res = moveUnitFree(clone, selUnit.id, lon, lat);
          if (res.ok) {
            if (res.fx) effectsRef.current = [...effectsRef.current, res.fx];
            if (res.trapRoll) {
              setRollCheck(res.trapRoll);
              tacticalAudio.playAlert();
            } else {
              tacticalAudio.playMove();
            }
            return res.state;
          }
          showToast('Click inside the blue circle to move there');
          return prev;
        }

        if (clickedUnit) {
          tacticalAudio.playClick();
          return { ...prev, selectedUnitId: clickedUnit.id };
        }

        return prev;
      });
    },
    [screen, showToast]
  );

  const handleExecuteOp = useCallback(
    (opId: OperationId, theaterId: TheaterId) => {
      setGameState((prev) => {
        const clone: GameState = {
          ...prev,
          units: prev.units.map((u) => ({ ...u })),
          factions: Object.fromEntries(
            Object.entries(prev.factions).map(([k, v]) => [k, { ...v, sanctionedBy: [...v.sanctionedBy], equipmentStockpile: { ...v.equipmentStockpile } }])
          ) as Record<FactionId, GameState['factions'][FactionId]>,
          logs: [...prev.logs],
        };
        const res = executeTacticalOperation(clone, opId, theaterId);
        if (!res.ok) {
          if (res.error) showToast(res.error);
          tacticalAudio.playAlert();
          return prev;
        }
        if (res.fx.length > 0) effectsRef.current = [...effectsRef.current, ...res.fx];
        if (res.rollCheck) {
          setRollCheck(res.rollCheck);
          tacticalAudio.playClick();
          showToast(`${res.rollCheck.title}: ${res.rollCheck.roll}/${res.rollCheck.chance}% ${res.rollCheck.tierLabel}`);
        }
        return res.state;
      });
    },
    [showToast]
  );

  const handleSendAllyRequest = useCallback(
    (allyId: string, reqId: AllyRequestId, theaterId: TheaterId) => {
      tacticalAudio.playRadioSquelch();
      setGameState((prev) => {
        const clone: GameState = {
          ...prev,
          units: prev.units.map((u) => ({ ...u })),
          factions: Object.fromEntries(
            Object.entries(prev.factions).map(([k, v]) => [
              k,
              { ...v, sanctionedBy: [...v.sanctionedBy], equipmentStockpile: { ...v.equipmentStockpile } },
            ])
          ) as Record<FactionId, GameState['factions'][FactionId]>,
          logs: [...prev.logs],
        };
        const res = sendAllyRequest(clone, allyId as FactionId, reqId, theaterId);
        if (res.fx.length > 0) {
          effectsRef.current = [...effectsRef.current, ...res.fx];
          tacticalAudio.playJetFlyby();
        }
        setRollCheck(res.rollCheck);
        showToast(`${res.rollCheck.title}: ${res.rollCheck.tierLabel}`);
        return res.state;
      });
    },
    [showToast]
  );

  const handleEnterArea = useCallback(
    (_areaName?: string, _terrain?: TerrainType) => {
      showToast('Click an enemy unit inside your attack ring to start a scoped battle');
    },
    [showToast]
  );

  const handleQuickResolveEngagement = useCallback(() => {
    const eng = pendingEngagement;
    if (!eng) return;
    setPendingEngagement(null);
    const attackerId = eng.initiatedBy === 'enemy' ? eng.enemyUnitIds[0] : eng.playerUnitIds[0];
    const defenderId = eng.initiatedBy === 'enemy' ? eng.playerUnitIds[0] : eng.enemyUnitIds[0];
    if (!attackerId || !defenderId) return;
    setGameState((prev) => {
      const clone: GameState = {
        ...prev,
        hexes: { ...prev.hexes },
        units: prev.units.map((u) => ({ ...u })),
        factions: { ...prev.factions },
        logs: [...prev.logs],
      };
      const att = clone.units.find((u) => u.id === attackerId);
      const res = attackUnitFree(clone, attackerId, defenderId);
      if (res.ok) {
        effectsRef.current = [...effectsRef.current, ...res.fx];
        tacticalAudio.playStrikeForWeapon(att ? WEAPONS[att.weaponId]?.category : undefined);
        if (res.rollCheck) setRollCheck(res.rollCheck);
        if (res.summary) showToast(res.summary);
        return res.state;
      }
      return prev;
    });
  }, [pendingEngagement, showToast]);

  const handleFightLiveEngagement = useCallback(() => {
    const eng = pendingEngagement;
    if (!eng) return;
    setPendingEngagement(null);
    tacticalAudio.playRadioSquelch();
    setDrawer('none');
    setActiveBattle(createStreetBattle(gameState, eng));
  }, [pendingEngagement, gameState]);

  const handleExitBattle = useCallback(
    (finalBattle: StreetBattleState) => {
      setGameState((prev) => {
        // Compute proportional surviving strength ONLY for the specific campaign units that actually fought!
        const weightSum = new Map<string, number>();
        const aliveWeightedHp = new Map<string, number>();
        finalBattle.units.forEach((bu) => {
          if (!bu.sourceUnitId || bu.strengthWeight <= 0) return;
          weightSum.set(bu.sourceUnitId, (weightSum.get(bu.sourceUnitId) ?? 0) + bu.strengthWeight);
          aliveWeightedHp.set(
            bu.sourceUnitId,
            (aliveWeightedHp.get(bu.sourceUnitId) ?? 0) + bu.strengthWeight * Math.max(0, bu.hp)
          );
        });

        const nextUnits = prev.units
          .map((u) => {
            if (!weightSum.has(u.id)) return u;
            const totalW = weightSum.get(u.id)!;
            const hpPct = aliveWeightedHp.get(u.id)! / Math.max(0.01, totalW);
            const newStrength = Math.round(Math.max(0, Math.min(100, hpPct)));
            // Prevent one small skirmish from accidentally erasing a healthy brigade on early retreat
            const floor = finalBattle.outcome === 'victory' && u.factionId === prev.playerFactionId ? 18 : 0;
            return {
              ...u,
              strength: Math.max(floor, newStrength),
              hasAttacked: u.factionId === prev.playerFactionId ? true : u.hasAttacked,
            };
          })
          .filter((u) => u.strength > 0);

        const pState = prev.factions[prev.playerFactionId];
        const nextFactions = {
          ...prev.factions,
          [prev.playerFactionId]: {
            ...pState,
            score: pState.score + (finalBattle.outcome === 'victory' ? 50 : finalBattle.enemyKills * 6),
            hexesCaptured: pState.hexesCaptured + (finalBattle.outcome === 'victory' ? 1 : 0),
          },
        };
        const nextLogs = [
          {
            id: `battle_${Date.now()}`,
            turn: prev.turn,
            dateLabel: formatDateLabel(prev.currentYear, prev.currentMonth, prev.currentDay),
            category: 'combat' as const,
            theaterId: finalBattle.theaterId,
            factionId: prev.playerFactionId,
            title: `${finalBattle.areaName} Live Battle: ${finalBattle.outcome.toUpperCase()}`,
            detail:
              finalBattle.outcomeReason ||
              `Eliminated ${finalBattle.enemyKills} enemy fighter(s); lost ${finalBattle.playerLosses}.`,
          },
          ...prev.logs,
        ];

        return {
          ...prev,
          units: nextUnits,
          factions: nextFactions,
          logs: nextLogs,
          selectedUnitId: nextUnits.some((u) => u.id === prev.selectedUnitId) ? prev.selectedUnitId : null,
        };
      });

      setActiveBattle(null);
      if (finalBattle.outcome === 'victory') {
        tacticalAudio.playVictory();
        showToast(finalBattle.outcomeReason || `Victory in ${finalBattle.areaName}!`);
      } else if (finalBattle.outcome === 'defeat') {
        tacticalAudio.playAlert();
        showToast(`Withdrew from ${finalBattle.areaName}. Only participating units took losses.`);
      } else {
        tacticalAudio.playClick();
        showToast(`Returned from ${finalBattle.areaName}.`);
      }
    },
    [showToast]
  );

  const handleEndTurn = useCallback(() => {
    if (screen !== 'PLAYING') return;
    tacticalAudio.playTurnAdvance();
    setGameState((prev) => {
      const clone: GameState = {
        ...prev,
        hexes: Object.fromEntries(Object.entries(prev.hexes).map(([k, v]) => [k, { ...v }])),
        units: prev.units.map((u) => ({ ...u })),
        factions: Object.fromEntries(
          Object.entries(prev.factions).map(([k, v]) => [
            k,
            { ...v, sanctionedBy: [...v.sanctionedBy], equipmentStockpile: { ...v.equipmentStockpile } },
          ])
        ) as Record<FactionId, GameState['factions'][FactionId]>,
        chokepoints: prev.chokepoints.map((c) => ({ ...c })),
        logs: [...prev.logs],
      };
      const { state: next, fx, incomingEngagement } = advanceTurnContinuous(clone);
      if (fx.length > 0) {
        effectsRef.current = [...effectsRef.current, ...fx.slice(0, 14)];
        tacticalAudio.playStrike();
      }
      saveGameToSlot(next, `autosave_${next.playerFactionId}`, `Autosave · ${FACTIONS[next.playerFactionId].shortName} T${next.turn}`);
      setSaves(listSaveSlots());
      if (next.victoryState?.ended) {
        tacticalAudio.playVictory();
      }
      if (incomingEngagement) {
        const defU = next.units.find((u) => u.id === incomingEngagement.defenderId);
        const attU = next.units.find((u) => u.id === incomingEngagement.attackerId);
        if (defU && attU) {
          const th = THEATERS[incomingEngagement.theaterId];
          const ulon = defU.lon ?? th.centerLon;
          const ulat = defU.lat ?? th.centerLat;
          let bestLm = th.landmarks.find((l) => l.terrain !== 'water') ?? th.landmarks[0];
          let bestD = Infinity;
          for (const lm of th.landmarks) {
            if (lm.terrain === 'water') continue;
            const d = Math.hypot(lm.lon - ulon, lm.lat - ulat);
            if (d < bestD) {
              bestD = d;
              bestLm = lm;
            }
          }
          tacticalAudio.playAlert();
          setPendingEngagement({
            areaName: bestLm?.name ?? th.shortName,
            theaterId: incomingEngagement.theaterId,
            terrain: bestLm?.terrain ?? 'urban',
            playerUnitIds: [defU.id],
            enemyUnitIds: [attU.id],
            playerFactionId: defU.factionId,
            enemyFactionId: attU.factionId,
            initiatedBy: 'enemy',
          });
        }
      }
      return next;
    });
    setShowTurnSummary(true);
  }, [screen]);

  const handleFortify = useCallback(() => {
    setGameState((prev) => {
      if (!prev.selectedUnitId) return prev;
      const clone: GameState = { ...prev, hexes: { ...prev.hexes }, units: prev.units.map((u) => ({ ...u })), factions: { ...prev.factions } };
      const res = fortifyUnitHex(clone, prev.selectedUnitId);
      if (res.ok) {
        tacticalAudio.playClick();
        showToast('Position fortified (+defense bonus)');
      }
      return res.state;
    });
  }, [showToast]);

  const handleReinforce = useCallback(() => {
    setGameState((prev) => {
      if (!prev.selectedUnitId) return prev;
      const clone: GameState = { ...prev, units: prev.units.map((u) => ({ ...u })), factions: { ...prev.factions } };
      const res = resupplyReinforceUnit(clone, prev.selectedUnitId);
      if (res.ok) {
        tacticalAudio.playClick();
        showToast('Unit resupplied and reinforced');
      } else {
        showToast('Insufficient treasury or munitions');
      }
      return res.state;
    });
  }, [showToast]);

  const handleProcure = useCallback(
    (weaponId: string, theaterId: TheaterId) => {
      setGameState((prev) => {
        const clone: GameState = { ...prev, hexes: { ...prev.hexes }, units: prev.units.map((u) => ({ ...u })), factions: { ...prev.factions }, logs: [...prev.logs] };
        const res = procureWeaponUnit(clone, prev.playerFactionId, weaponId, theaterId);
        if (res.ok) {
          tacticalAudio.playMove();
          showToast(`Deployed ${WEAPONS[weaponId]?.name} to ${THEATERS[theaterId].shortName}`);
          jumpToTheater(theaterId);
        } else if (res.error) {
          tacticalAudio.playAlert();
          showToast(res.error);
        }
        return res.state;
      });
    },
    [jumpToTheater, showToast]
  );

  const handleSetMobilization = useCallback((level: number) => {
    tacticalAudio.playClick();
    setGameState((prev) => ({
      ...prev,
      factions: {
        ...prev.factions,
        [prev.playerFactionId]: {
          ...prev.factions[prev.playerFactionId],
          mobilizationLevel: level,
        },
      },
    }));
  }, []);

  const handleDiplomacyAction = useCallback(
    (
      targetId: FactionId,
      action: 'declare_war' | 'ceasefire' | 'alliance' | 'send_aid' | 'fund_proxy' | 'impose_sanctions' | 'lift_sanctions'
    ) => {
      setGameState((prev) => {
        const clone: GameState = {
          ...prev,
          relations: { ...prev.relations },
          factions: Object.fromEntries(
            Object.entries(prev.factions).map(([k, v]) => [k, { ...v, sanctionedBy: [...v.sanctionedBy] }])
          ) as Record<FactionId, GameState['factions'][FactionId]>,
          logs: [...prev.logs],
        };
        const res = performDiplomacyAction(clone, prev.playerFactionId, targetId, action);
        if (res.ok) {
          tacticalAudio.playAlert();
          showToast(res.message);
        } else {
          showToast(res.message);
        }
        return res.state;
      });
    },
    [showToast]
  );

  const handleToggleChokepoint = useCallback(
    (cpId: string) => {
      setGameState((prev) => {
        const clone: GameState = { ...prev, chokepoints: prev.chokepoints.map((c) => ({ ...c })), logs: [...prev.logs] };
        const res = toggleChokepoint(clone, cpId);
        if (res.ok) {
          tacticalAudio.playAlert();
          showToast(res.message);
        }
        return res.state;
      });
    },
    [showToast]
  );

  const activeThDef = gameState.activeTheaterId ? THEATERS[gameState.activeTheaterId] : null;

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (screen !== 'PLAYING') return;
      if (e.key === 'Escape') {
        setDrawer('none');
        setShowTurnSummary(false);
        setGameState((p) => ({ ...p, selectedUnitId: null }));
      } else if (e.key.toLowerCase() === 'e') {
        setDrawer((d) => (d === 'economy' ? 'none' : 'economy'));
      } else if (e.key.toLowerCase() === 'd') {
        setDrawer((d) => (d === 'diplomacy' ? 'none' : 'diplomacy'));
      } else if (e.key.toLowerCase() === 'l') {
        setDrawer((d) => (d === 'intel' ? 'none' : 'intel'));
      } else if (e.key.toLowerCase() === 'g') {
        jumpToGlobal();
      } else if (e.key.toLowerCase() === 'm') {
        setMuted(tacticalAudio.toggleMute());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, jumpToGlobal]);

  const playerDef = FACTIONS[gameState.playerFactionId];
  const playerState = gameState.factions[gameState.playerFactionId];
  const selectedUnit = useMemo(
    () => (gameState.selectedUnitId ? gameState.units.find((u) => u.id === gameState.selectedUnitId) ?? null : null),
    [gameState.selectedUnitId, gameState.units]
  );
  const selectedWeapon = selectedUnit ? WEAPONS[selectedUnit.weaponId] : null;

  const readyUnits = useMemo(
    () =>
      gameState.units.filter(
        (u) =>
          u.factionId === gameState.playerFactionId &&
          (!gameState.activeTheaterId || u.theaterId === gameState.activeTheaterId) &&
          (!u.hasAttacked || u.moveLeft > 0.25)
      ),
    [gameState.units, gameState.playerFactionId, gameState.activeTheaterId]
  );

  const handleNextReadyUnit = useCallback(() => {
    if (readyUnits.length === 0) {
      showToast('All units finished — click End Turn!');
      return;
    }
    const idx = readyUnits.findIndex((u) => u.id === gameState.selectedUnitId);
    const next = readyUnits[(idx + 1) % readyUnits.length];
    tacticalAudio.playClick();
    setGameState((prev) => ({
      ...prev,
      selectedUnitId: next.id,
      activeTheaterId: next.theaterId,
    }));
  }, [readyUnits, gameState.selectedUnitId, showToast]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0C1211] text-[#D4DAD1]">
      {/* LIVE FULL-BLEED CONTINUOUS WARGAME CANVAS */}
      <WarRoomCanvas
        gameState={gameState}
        activeTheaterId={gameState.activeTheaterId}
        mapLayer={mapLayer}
        zoomAction={zoomAction}
        effectsRef={effectsRef}
        isTitleOrSetup={screen === 'TITLE' || screen === 'SETUP'}
        onMapClick={handleFreeMapClick}
        onTheaterSelect={jumpToTheater}
        onEnterArea={handleEnterArea}
        onHover={setHoverInfo}
      />

      {/* TITLE SCREEN */}
      {screen === 'TITLE' && (
        <TitleOverlay
          saves={saves}
          onNewCampaign={() => {
            tacticalAudio.playClick();
            setScreen('SETUP');
          }}
          onQuickSkirmish={handleQuickSkirmish}
          onLoadSave={handleLoadSave}
          onDeleteSave={handleDeleteSave}
        />
      )}

      {/* SCENARIO & 30-FACTION SETUP */}
      {screen === 'SETUP' && (
        <CampaignSetup
          year={setupYear}
          selectedFactionId={setupFactionId}
          cadence={setupCadence}
          difficulty={setupDifficulty}
          onYearChange={setSetupYear}
          onFactionChange={(fid) => {
            setSetupFactionId(fid);
            const th = FACTIONS[fid].homeTheaters[0];
            if (th) {
              setGameState((prev) => ({ ...prev, activeTheaterId: th }));
            }
          }}
          onCadenceChange={setSetupCadence}
          onDifficultyChange={setSetupDifficulty}
          onFocusTheater={(tid) => jumpToTheater(tid as TheaterId)}
          onStart={() => handleStartCampaign()}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {/* ACTIVE GAMEPLAY COMMAND HUD */}
      {screen === 'PLAYING' && (
        <>
          {/* TOP COMMAND BAR */}
          <header className="fixed top-0 left-0 right-0 h-12 z-30 bg-[#101613]/95 border-b border-[#2E3830] px-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setScreen('TITLE')}
                title="Main Menu"
                className="text-[#8B9689] hover:text-[#EBA346] transition-colors cursor-pointer shrink-0"
              >
                <Home className="w-4 h-4" />
              </button>
              <span className="font-display text-lg font-bold tracking-tight text-[#E8EDE5] whitespace-nowrap shrink-0">
                Frontline Atlas
              </span>
              <span className="text-[#2E3830] hidden sm:inline">|</span>
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-4 shrink-0" style={{ backgroundColor: playerDef.color }} />
                <span className="text-xs font-semibold text-[#E8EDE5] truncate whitespace-nowrap">
                  {playerDef.shortName}
                </span>
                <span className="text-xs font-mono text-[#D98A2B] whitespace-nowrap hidden md:inline">
                  {formatDateLabel(gameState.currentYear, gameState.currentMonth, gameState.currentDay)} · T{gameState.turn}
                </span>
              </div>
            </div>

            {/* Plain-English Resources */}
            <div className="hidden lg:flex items-center gap-5 font-mono text-xs text-[#C9CFC6]">
              <span>
                <span className="text-[#7D887C] mr-1">Cash</span>
                ${playerState.treasury}M
              </span>
              <span>
                <span className="text-[#7D887C] mr-1">Ammo</span>
                {playerState.munitions}
              </span>
              <span>
                <span className="text-[#7D887C] mr-1">Fuel</span>
                {playerState.fuel}
              </span>
              <span>
                <span className="text-[#7D887C] mr-1">Troops</span>
                {playerState.manpower.toFixed(0)}k
              </span>
              <span>
                <span className="text-[#7D887C] mr-1">Oil</span>
                <span className={gameState.oilPrice >= 100 ? 'text-[#EBA346]' : 'text-[#C9CFC6]'}>
                  ${gameState.oilPrice}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMuted(tacticalAudio.toggleMute())}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 text-[#8B9689] hover:text-white cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleEndTurn}
                className="px-4 py-1.5 bg-[#D98A2B] text-[#0C1211] font-semibold text-xs hover:bg-[#EBA346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                End Turn
              </button>
            </div>
          </header>

          {/* SIMPLE GUIDED ACTION BAR */}
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-[#101613]/92 border border-[#3B473D] px-4 py-1.5 text-xs shadow-lg whitespace-nowrap">
            {activeThDef && (
              <span className="font-mono text-[10px] text-[#EBA346] border-r border-[#2E3830] pr-3">
                {activeThDef.shortName.toUpperCase()}
                {activeThDef.allowedFactions
                  ? ` · ${activeThDef.allowedFactions.map((f) => FACTIONS[f].shortName).join(' vs ')}`
                  : ''}
              </span>
            )}
            <span className="text-[#E8EDE5]">
              {!gameState.activeTheaterId
                ? 'Click any conflict marker to enter that battlefield'
                : selectedUnit && selectedUnit.factionId === gameState.playerFactionId
                  ? 'Click inside blue circle to move · Click red-ringed enemy to attack'
                  : readyUnits.length > 0
                    ? `${readyUnits.length} unit${readyUnits.length === 1 ? '' : 's'} ready — click a unit to command`
                    : 'All orders finished — click End Turn'}
            </span>
            {readyUnits.length > 0 && gameState.activeTheaterId && (
              <button
                type="button"
                onClick={handleNextReadyUnit}
                className="px-2.5 py-0.5 bg-[#24394A] border border-[#4B89B8] text-[#CFE8FC] font-medium hover:bg-[#2E4960] cursor-pointer"
              >
                Next Unit ({readyUnits.length})
              </button>
            )}
          </div>

          {/* LEFT THEATER SWITCHER RAIL */}
          <nav
            aria-label="Conflict theaters"
            className="fixed left-3 top-16 z-20 flex flex-col gap-1 bg-[#101613]/90 border border-[#2E3830] p-1.5 max-h-[calc(100vh-180px)] overflow-y-auto"
          >
            <button
              type="button"
              onClick={jumpToGlobal}
              className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-left transition-colors whitespace-nowrap cursor-pointer ${
                !gameState.activeTheaterId ? 'bg-[#263028] text-[#EBA346]' : 'text-[#A9B5A5] hover:bg-[#1A231C]'
              }`}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              World Map
            </button>
            <div className="h-px bg-[#232C25] my-0.5" />
            {THEATER_LIST.map((th) => {
              const hasConflict = gameState.activeConflicts.some((c) => c.theaterId === th.id);
              const active = gameState.activeTheaterId === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => jumpToTheater(th.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] text-left transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-[#263028] text-[#EBA346] font-semibold' : 'text-[#C2CAC0] hover:bg-[#1A231C]'
                  }`}
                >
                  <span>{th.shortName}</span>
                  {hasConflict && <span className="text-[9px] font-mono text-[#DC7068]">WAR</span>}
                </button>
              );
            })}
          </nav>

          {/* ZOOM CONTROLS (top-right edge) */}
          <div className="fixed right-3 top-16 z-20 flex flex-col bg-[#101613]/90 border border-[#2E3830]">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoomAction({ factor: 1.38, nonce: Date.now() + Math.random() })}
              className="p-2 text-[#C9CFC6] hover:text-[#EBA346] hover:bg-[#1A231C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="h-px bg-[#2E3830]" />
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoomAction({ factor: 0.72, nonce: Date.now() + Math.random() })}
              className="p-2 text-[#C9CFC6] hover:text-[#EBA346] hover:bg-[#1A231C] cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          {/* SELECTED UNIT INSPECTOR */}
          {selectedUnit && selectedWeapon && (
            <div className="fixed left-3 bottom-14 z-20 w-80 bg-[#111714]/95 border border-[#2E3830] p-3.5 shadow-xl">
              <div>
                <div className="flex items-start justify-between gap-2.5">
                  <img
                    src={getCommander(selectedUnit.factionId).portraitUrl}
                    alt={getCommander(selectedUnit.factionId).name}
                    className="w-12 h-12 object-cover border border-[#D98A2B]/80 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-mono text-[#D98A2B] truncate">
                      {getCommander(selectedUnit.factionId).name} · {FACTIONS[selectedUnit.factionId].shortName}
                    </div>
                    <h4 className="font-display text-lg font-bold text-[#E8EDE5] leading-tight truncate">
                      {selectedUnit.name}
                    </h4>
                    <div className="text-[10.5px] text-[#9BA599] truncate">
                      {previewUnitParticipants(selectedUnit.strength, selectedWeapon.category, FACTIONS[selectedUnit.factionId].isNonState).label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGameState((p) => ({ ...p, selectedUnitId: null }))}
                    className="text-[#7D887C] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[10px] font-mono text-[#7D887C] mt-1.5">
                  {selectedWeapon.realSpec}
                </div>

                {/* Plain-English Unit Stats */}
                <div className="mt-2.5 grid grid-cols-4 gap-2 font-mono text-[10px]">
                  <div>
                    <div className="text-[#7D887C]">Health</div>
                    <div className="text-xs font-semibold text-[#E8EDE5]">{selectedUnit.strength}%</div>
                  </div>
                  <div>
                    <div className="text-[#7D887C]">Supply</div>
                    <div className={`text-xs font-semibold ${selectedUnit.supply < 50 ? 'text-[#DC7068]' : 'text-[#8FB38A]'}`}>
                      {selectedUnit.supply}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7D887C]">Ammo</div>
                    <div className="text-xs font-semibold text-[#E8EDE5]">{selectedUnit.ammo}%</div>
                  </div>
                  <div>
                    <div className="text-[#7D887C]">Moves</div>
                    <div className="text-xs font-semibold text-[#EBA346]">
                      {selectedUnit.moveLeft.toFixed(1)}/{selectedUnit.maxMove}
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-mono text-[#9BA599]">
                  <span>Morale {selectedUnit.morale}%</span>
                  <span className={(selectedUnit.suppression ?? 0) >= 40 ? 'text-[#F2A33C]' : ''}>
                    Pinned {selectedUnit.suppression ?? 0}%
                  </span>
                  <span>
                    {selectedUnit.jammedTurns && selectedUnit.jammedTurns > 0
                      ? 'EW Jammed'
                      : selectedUnit.concealed && !selectedUnit.spotted
                        ? 'Hidden'
                        : selectedUnit.spotted
                          ? 'Spotted'
                          : 'Exposed'}
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] font-mono text-[#7D887C]">
                  <span>ATK {Math.max(selectedWeapon.softAttack, selectedWeapon.hardAttack)}</span>
                  <span>DEF {selectedWeapon.defense}</span>
                  <span>RNG {selectedWeapon.range}</span>
                  {selectedUnit.entrenchment > 0 && <span className="text-[#87D194]">Dug-In Lv{selectedUnit.entrenchment}</span>}
                </div>

                {selectedUnit.factionId === gameState.playerFactionId && (
                  <div className="mt-3 pt-2.5 border-t border-[#232C25] space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleFortify}
                        disabled={selectedUnit.hasAttacked || selectedUnit.entrenchment >= 3}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs bg-[#1A231C] border border-[#2E3830] text-[#D4DAD1] hover:border-[#D98A2B] disabled:opacity-40 cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        Dig In
                      </button>
                      <button
                        type="button"
                        onClick={handleReinforce}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs bg-[#1A231C] border border-[#2E3830] text-[#D4DAD1] hover:border-[#D98A2B] cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Resupply
                      </button>
                    </div>
                    <div className="text-[10px] text-[#8B9689] font-mono text-center">
                      Click a red-ringed enemy in range to engage
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BOTTOM COMMAND DOCK */}
          <footer className="fixed bottom-0 left-0 right-0 h-12 z-30 bg-[#101613]/95 border-t border-[#2E3830] px-4 flex items-center justify-between gap-4">
            {/* Map Layer Controls */}
            <div className="flex items-center gap-1 overflow-x-auto">
              <Layers className="w-3.5 h-3.5 text-[#7D887C] mr-1.5 shrink-0" />
              {[
                { id: 'political', label: 'Frontlines' },
                { id: 'topo', label: 'Terrain' },
                { id: 'supply', label: 'Supply' },
                { id: 'coverage', label: 'Air / EW' },
                { id: 'sanctions', label: 'Sanctions' },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    tacticalAudio.playClick();
                    setMapLayer(l.id as MapLayer);
                  }}
                  className={`px-2.5 py-1 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    mapLayer === l.id
                      ? 'bg-[#263028] text-[#EBA346] font-medium'
                      : 'text-[#8B9689] hover:text-[#E8EDE5]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {/* Grand Strategy Drawers */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  tacticalAudio.playClick();
                  setDrawer((d) => (d === 'ops' ? 'none' : 'ops'));
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border whitespace-nowrap transition-colors cursor-pointer ${
                  drawer === 'ops'
                    ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                    : 'bg-[#141C17] border-[#2E3830] text-[#D4DAD1] hover:border-[#404D42]'
                }`}
              >
                <Radar className="w-3.5 h-3.5" />
                Ops &amp; Intel
              </button>
              <button
                type="button"
                onClick={() => {
                  tacticalAudio.playRadioSquelch();
                  setDrawer((d) => (d === 'allies' ? 'none' : 'allies'));
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border whitespace-nowrap transition-colors cursor-pointer ${
                  drawer === 'allies'
                    ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                    : 'bg-[#141C17] border-[#2E3830] text-[#D4DAD1] hover:border-[#404D42]'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Allies Comms
              </button>
              <button
                type="button"
                onClick={() => {
                  tacticalAudio.playClick();
                  setDrawer((d) => (d === 'economy' ? 'none' : 'economy'));
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border whitespace-nowrap transition-colors cursor-pointer ${
                  drawer === 'economy'
                    ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                    : 'bg-[#141C17] border-[#2E3830] text-[#D4DAD1] hover:border-[#404D42]'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                Economy
              </button>
              <button
                type="button"
                onClick={() => {
                  tacticalAudio.playClick();
                  setDrawer((d) => (d === 'diplomacy' ? 'none' : 'diplomacy'));
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border whitespace-nowrap transition-colors cursor-pointer ${
                  drawer === 'diplomacy'
                    ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                    : 'bg-[#141C17] border-[#2E3830] text-[#D4DAD1] hover:border-[#404D42]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                Diplomacy
              </button>
              <button
                type="button"
                onClick={() => {
                  tacticalAudio.playClick();
                  setDrawer((d) => (d === 'intel' ? 'none' : 'intel'));
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border whitespace-nowrap transition-colors cursor-pointer ${
                  drawer === 'intel'
                    ? 'bg-[#263028] border-[#D98A2B] text-[#EBA346]'
                    : 'bg-[#141C17] border-[#2E3830] text-[#D4DAD1] hover:border-[#404D42]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Log & Saves
              </button>
            </div>
          </footer>

          {/* DOCKABLE GRAND STRATEGY DRAWERS */}
          {drawer === 'ops' && (
            <OpsDrawer
              gameState={gameState}
              activeTheaterId={gameState.activeTheaterId}
              onClose={() => setDrawer('none')}
              onExecuteOp={handleExecuteOp}
            />
          )}
          {drawer === 'allies' && (
            <AllyCommsDrawer
              gameState={gameState}
              activeTheaterId={gameState.activeTheaterId}
              onClose={() => setDrawer('none')}
              onSendRequest={handleSendAllyRequest}
            />
          )}
          {drawer === 'economy' && (
            <EconomyDrawer
              gameState={gameState}
              onClose={() => setDrawer('none')}
              onProcure={handleProcure}
              onSetMobilization={handleSetMobilization}
            />
          )}
          {drawer === 'diplomacy' && (
            <DiplomacyDrawer
              gameState={gameState}
              onClose={() => setDrawer('none')}
              onDiplomacyAction={handleDiplomacyAction}
              onToggleChokepoint={handleToggleChokepoint}
            />
          )}
          {drawer === 'intel' && (
            <IntelDrawer
              gameState={gameState}
              saves={saves}
              onClose={() => setDrawer('none')}
              onFocusTheater={(tid) => {
                jumpToTheater(tid);
                setDrawer('none');
              }}
              onSaveGame={handleSaveGame}
              onLoadSave={handleLoadSave}
              onDeleteSave={handleDeleteSave}
            />
          )}

          {/* TOTAL WAR-STYLE PRE-BATTLE ENGAGEMENT BRIEFING */}
          {pendingEngagement && (
            <BattleBriefingModal
              gameState={gameState}
              engagement={pendingEngagement}
              onFightLive={handleFightLiveEngagement}
              onQuickResolve={handleQuickResolveEngagement}
              onCancel={pendingEngagement.initiatedBy === 'player' ? () => setPendingEngagement(null) : undefined}
            />
          )}

          {/* LIVE 01-100 LUCKY-NUMBER ROLL RESULT (memoized dismiss prevents loop glitch!) */}
          <TacticalRollModal check={rollCheck} onDismiss={handleDismissRoll} />

          {/* HOVER TOOLTIP WITH LIVE TACTICAL ODDS BREAKDOWN */}
          {hoverInfo && hoverInfo.unit && drawer === 'none' && (
            <div
              className="fixed z-40 pointer-events-none bg-[#0E1412]/97 border border-[#3B473D] px-3 py-2.5 text-[11px] w-64 shadow-2xl"
              style={{
                left: Math.min(window.innerWidth - 280, hoverInfo.screenX + 16),
                top: Math.min(window.innerHeight - 210, hoverInfo.screenY + 16),
              }}
            >
              <div className="flex items-center justify-between font-mono text-[10px] text-[#8B9689]">
                <span>{FACTIONS[hoverInfo.unit.factionId].shortName} · {WEAPONS[hoverInfo.unit.weaponId]?.shortName}</span>
                <span>HP {hoverInfo.unit.strength}%</span>
              </div>
              <div className="text-[#E8EDE5] font-semibold mt-0.5 truncate">
                {hoverInfo.unit.name}
              </div>
              {hoverInfo.combatAnalysis && (
                <div className="mt-1.5 pt-1.5 border-t border-[#2A332C]">
                  <div className="flex items-baseline justify-between font-mono">
                    <span className={`text-xs font-bold ${
                      hoverInfo.combatAnalysis.hitChance >= 65
                        ? 'text-[#87D194]'
                        : hoverInfo.combatAnalysis.hitChance >= 45
                          ? 'text-[#EBA346]'
                          : 'text-[#F09278]'
                    }`}>
                      {hoverInfo.combatAnalysis.hitChance}% HIT · {hoverInfo.combatAnalysis.verdict.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[#D98A2B] mt-0.5">
                    {hoverInfo.combatAnalysis.tacticTag}
                  </div>
                  <div className="text-[10px] font-mono text-[#C9CFC6] mt-1">
                    DMG {hoverInfo.combatAnalysis.defenderDamageMin}–{hoverInfo.combatAnalysis.defenderDamageMax}% · Pin +{hoverInfo.combatAnalysis.suppressionInflicted}%
                    {hoverInfo.combatAnalysis.apsInterceptChance > 0 && ` · APS ${hoverInfo.combatAnalysis.apsInterceptChance}%`}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[9.5px]">
                    {hoverInfo.combatAnalysis.factors
                      .filter((f) => f.tone !== 'neutral')
                      .slice(0, 5)
                      .map((f, i) => (
                        <span key={`${f.label}_${i}`} className={f.tone === 'good' ? 'text-[#87D194]' : 'text-[#F09278]'}>
                          {f.label} {f.value > 0 ? `+${f.value}` : f.value}%
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TURN SUMMARY RECAP */}
          {showTurnSummary && gameState.lastTurnSummary && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 bg-[#111714]/96 border border-[#D98A2B] px-5 py-3.5 w-[min(92vw,440px)] shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="font-display text-lg font-bold text-[#E8EDE5]">
                  Turn {gameState.lastTurnSummary.turn} — {gameState.lastTurnSummary.dateLabel}
                </div>
                <button
                  type="button"
                  onClick={() => setShowTurnSummary(false)}
                  className="text-[#8B9689] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-3 font-mono text-[11px]">
                <div>
                  <div className="text-[#7D887C] text-[9px]">CAPTURED</div>
                  <div className="text-[#8FB38A] font-semibold">+{gameState.lastTurnSummary.hexesCaptured}</div>
                </div>
                <div>
                  <div className="text-[#7D887C] text-[9px]">LOST</div>
                  <div className="text-[#DC7068] font-semibold">-{gameState.lastTurnSummary.hexesLost}</div>
                </div>
                <div>
                  <div className="text-[#7D887C] text-[9px]">TREASURY</div>
                  <div className="text-[#E8EDE5] font-semibold">+${gameState.lastTurnSummary.treasuryDelta}M</div>
                </div>
                <div>
                  <div className="text-[#7D887C] text-[9px]">BRENT OIL</div>
                  <div className="text-[#EBA346] font-semibold">${gameState.lastTurnSummary.oilPrice}</div>
                </div>
              </div>
              {gameState.lastTurnSummary.keyEvents.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-[#232C25] space-y-1 max-h-24 overflow-y-auto">
                  {gameState.lastTurnSummary.keyEvents.slice(0, 3).map((ev) => (
                    <div key={ev.id} className="text-[11px] text-[#B6BFB3] truncate">
                      {ev.title}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VICTORY / DEFEAT MODAL */}
          {gameState.victoryState?.ended && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div className="bg-[#121815] border border-[#D98A2B] max-w-md w-full p-6 text-center shadow-2xl">
                <div className="text-xs font-mono text-[#D98A2B] tracking-widest">
                  {gameState.victoryState.outcome.toUpperCase()}
                </div>
                <h2 className="font-display text-4xl font-bold text-[#E8EDE5] mt-1">
                  {gameState.victoryState.title}
                </h2>
                <p className="text-sm text-[#B6BFB3] mt-3 leading-relaxed">
                  {gameState.victoryState.reason}
                </p>
                <div className="mt-5 grid grid-cols-3 gap-3 font-mono text-xs border-y border-[#232C25] py-3">
                  <div>
                    <div className="text-[#7D887C] text-[10px]">SCORE</div>
                    <div className="text-base text-[#E8EDE5]">{playerState.score}</div>
                  </div>
                  <div>
                    <div className="text-[#7D887C] text-[10px]">HEXES</div>
                    <div className="text-base text-[#8FB38A]">{playerState.hexesCaptured}</div>
                  </div>
                  <div>
                    <div className="text-[#7D887C] text-[10px]">TURNS</div>
                    <div className="text-base text-[#E8EDE5]">{gameState.turn}</div>
                  </div>
                </div>
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleStartCampaign()}
                    className="px-5 py-2 bg-[#D98A2B] text-[#0C1211] font-semibold text-sm hover:bg-[#EBA346] cursor-pointer"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameState((p) => ({ ...p, victoryState: null }))}
                    className="px-5 py-2 bg-[#1A231C] border border-[#3B473D] text-[#D4DAD1] text-sm hover:border-[#D98A2B] cursor-pointer"
                  >
                    Continue Sandbox
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* REAL-TIME "ENTER AREA" URBAN / VILLAGE STREET BATTLE */}
      {activeBattle && (
        <StreetBattleCanvas initialBattle={activeBattle} onExit={handleExitBattle} />
      )}

      {/* TACTICAL NOTIFICATION TOAST */}
      {toast && (
        <div className="fixed bottom-16 right-4 z-50 bg-[#141B17]/96 border border-[#D98A2B]/80 px-4 py-2 text-xs font-medium text-[#E8EDE5] shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
