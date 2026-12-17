import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  ArrowUpDown,
} from 'lucide-react';
import {
  Arena3DStage,
  ComboPulseEvent,
  ScoreArcEvent,
  SlamEvent,
} from './components/Arena3DStage';
import { ArenaHaloJumbotron } from './components/ArenaHaloJumbotron';
import { CenterComboBanner } from './components/CenterComboBanner';
import { ChromeCard } from './components/ChromeCard';
import { createRetryableLazy, LazyBoundary } from './components/LazyBoundary';
import { MatchupPlaque } from './components/MatchupPlaque';
import { SlabPedestal } from './components/SlabPedestal';
import { TitleScreen } from './components/TitleScreen';
import { PACK_CONFIGS } from './data/packs';
import { MODERN_PLAYERS } from './data/players';
import { getNextRefractorTier, REFRACTORS, rollSerialNumber } from './data/refractors';
import {
  DRILL_COST,
  FOIL_LAB_PTS_BONUS,
  getPrestigeCost,
  MAX_SLABS,
  MIN_DECK_SIZE,
  PRESTIGE_PTS_BONUS,
  REROLL_COST,
} from './data/shopConstants';
import { capturePendingDialogTrigger, useDialogFocus } from './hooks/useDialogFocus';

// Code-split secondary screens & modals with retryable lazy factories so initial FCP/TTI parses only the active stage
const hobbyShopLoader = createRetryableLazy(() =>
  import('./components/HobbyShop').then((m) => ({ default: m.HobbyShop }))
);
const collectionBinderLoader = createRetryableLazy(() =>
  import('./components/CollectionBinderModal').then((m) => ({
    default: m.CollectionBinderModal,
  }))
);
const customRookieLoader = createRetryableLazy(() =>
  import('./components/CustomRookieModal').then((m) => ({ default: m.CustomRookieModal }))
);
const deckAndPlaybookLoader = createRetryableLazy(() =>
  import('./components/DeckAndPlaybookModal').then((m) => ({
    default: m.DeckAndPlaybookModal,
  }))
);
const packRipperLoader = createRetryableLazy(() =>
  import('./components/PackRipperModal').then((m) => ({ default: m.PackRipperModal }))
);
const vaultBackupLoader = createRetryableLazy(() =>
  import('./components/VaultBackupModal').then((m) => ({ default: m.VaultBackupModal }))
);
import {
  getDynastyQuarterCashBonus,
  getDynastyStartingCash,
  getOvertimeRound,
  getRivalForRound,
  MAX_DYNASTY_RANK,
  PLAYOFF_RIVALS,
} from './data/rivals';
import { PSA_SLABS } from './data/slabs';
import {
  ALL_PLAY_COMBOS,
  evaluatePossession,
  generatePackCards,
  generateStarterDeck,
  getActiveSynergyPreview,
  shuffleArray,
} from './engine/scoring';
import {
  CardInstance,
  CollectionBinder,
  ComboLevels,
  CustomRookieConfig,
  GameMode,
  HallOfFame,
  PackType,
  Position,
  PossessionResult,
  QuarterPayout,
  SavedRunState,
  ScoreStep,
  ScreenPhase,
  SlabTemplate,
} from './types/game';
import { fireConfetti, resetConfetti } from './utils/confetti';
import { formatCompactScore } from './utils/formatScore';
import { sfx } from './utils/sound';
import {
  addSavedRookie,
  clearActiveRunStorage,
  deserializeSavedRun,
  loadActiveRunRaw,
  loadCollectionBinder,
  loadHallOfFame,
  recordCardsInBinder,
  recordVaultUpgradeInBinder,
  removeSavedRookie,
  saveActiveRun,
  saveCollectionBinder,
  saveHallOfFame,
  serializeCardForRun,
  validateSavedRunRaw,
} from './utils/storage';
import { mergeBinders, mergeHofs, sanitizeBinder, sanitizeHof } from './utils/vaultMerge';
import {
  getActiveRunWriteEpoch,
  mirrorBinderToIdb,
  mirrorHofToIdb,
  readIdbVaultWithTimeout,
  requestPersistentStorage,
} from './utils/vaultPersistence';

const HAND_SIZE = 7;
const BASE_POSSESSIONS = 3;
const BASE_SUBS = 3;
const POS_ORDER: Record<Position, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };

const DRILLABLE_COMBO_IDS = ALL_PLAY_COMBOS.filter((c) => c.id !== 'team_play').map((c) => c.id);

interface ScoringPlayback {
  played: CardInstance[];
  result: PossessionResult;
  stepIdx: number;
}

function rollShopSlabs(owned: SlabTemplate[], count = 3): SlabTemplate[] {
  const ownedIds = new Set(owned.map((s) => s.id));
  const pool = shuffleArray(PSA_SLABS.filter((s) => !ownedIds.has(s.id)));
  return pool.slice(0, count);
}

function rollShopDrills(count = 3, favoredIds: string[] = []): string[] {
  const validFavored = favoredIds.filter((id) => DRILLABLE_COMBO_IDS.includes(id));
  const picked: string[] = [];
  if (validFavored.length > 0) {
    const pick = shuffleArray(validFavored)[0];
    picked.push(pick);
  }
  const rest = shuffleArray(DRILLABLE_COMBO_IDS.filter((id) => !picked.includes(id)));
  return [...picked, ...rest].slice(0, count);
}

const EMPTY_SLAB_IDS = new Set<string>();

function stepAccentToHex(accent: string): string {
  switch (accent) {
    case 'cyan':
      return '#38bdf8';
    case 'purple':
      return '#c084fc';
    case 'emerald':
      return '#34d399';
    case 'rose':
      return '#fb7185';
    default:
      return '#fbbf24';
  }
}

function formatStepPopText(step: ScoreStep | null): string | undefined {
  if (!step) return undefined;
  const parts: string[] = [];
  if (step.deltaPts !== undefined && step.deltaPts !== 0) {
    parts.push(`${step.deltaPts > 0 ? `+${step.deltaPts}` : step.deltaPts} PTS`);
  }
  if (step.deltaMult !== undefined && step.deltaMult !== 0) {
    parts.push(`${step.deltaMult > 0 ? `+${step.deltaMult}` : step.deltaMult}x`);
  }
  if (step.multFactor !== undefined && step.multFactor !== 1) {
    parts.push(`×${step.multFactor}`);
  }
  if (step.deltaCash !== undefined && step.deltaCash > 0) {
    parts.push(`+$${step.deltaCash}`);
  }
  return parts.length > 0 ? parts.join(' • ') : undefined;
}

export default function App() {
  const [phase, setPhase] = useState<ScreenPhase>('title');
  const [mode, setMode] = useState<GameMode>('playoffs');
  const [dynastyRank, setDynastyRank] = useState(1);
  const [soundOn, setSoundOn] = useState(true);
  const [hof, setHof] = useState<HallOfFame>(() => loadHallOfFame());
  const [binder, setBinder] = useState<CollectionBinder>(() => loadCollectionBinder());
  const [savedRun, setSavedRun] = useState<SavedRunState | null>(() => loadActiveRunRaw());
  const [idbHydrated, setIdbHydrated] = useState(false);
  const [showBinder, setShowBinder] = useState(false);
  const [showRookieMaker, setShowRookieMaker] = useState(false);
  const [showVaultBackup, setShowVaultBackup] = useState(false);
  const [modalTab, setModalTab] = useState<'deck' | 'playbook' | null>(null);

  const phaseRef = useRef<ScreenPhase>(phase);
  phaseRef.current = phase;
  const idbAvailableRef = useRef(false);
  const lastSavedRunRef = useRef<SavedRunState | null>(savedRun);
  const didMountHofRef = useRef(false);
  const didMountBinderRef = useRef(false);

  // Core Run State
  const [deck, setDeck] = useState<CardInstance[]>([]);
  const [slabs, setSlabs] = useState<SlabTemplate[]>([]);
  const [comboLevels, setComboLevels] = useState<ComboLevels>({});
  const [comboPlayCounts, setComboPlayCounts] = useState<Record<string, number>>({});
  const [packsRippedRun, setPacksRippedRun] = useState(0);
  const [upgradesBoughtRun, setUpgradesBoughtRun] = useState(0);
  const [cash, setCash] = useState(8);
  const [roundIdx, setRoundIdx] = useState(0);
  const [quarter, setQuarter] = useState(1);

  // Live Quarter State
  const [drawPile, setDrawPile] = useState<CardInstance[]>([]);
  const [hand, setHand] = useState<CardInstance[]>([]);
  const [discardPile, setDiscardPile] = useState<CardInstance[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'position' | 'rarity'>('position');
  const [quarterScore, setQuarterScore] = useState(0);
  const [possessionsLeft, setPossessionsLeft] = useState(BASE_POSSESSIONS);
  const [possessionsUsed, setPossessionsUsed] = useState(0);
  const [subsLeft, setSubsLeft] = useState(BASE_SUBS);
  const [subsUsed, setSubsUsed] = useState(0);
  const [lastComboId, setLastComboId] = useState<string | null>(null);
  const [quarterPlayedComboIds, setQuarterPlayedComboIds] = useState<string[]>([]);
  const [bestPlayThisRun, setBestPlayThisRun] = useState(0);

  // Consolidated Scoring Playback State
  const [scoring, setScoring] = useState<ScoringPlayback | null>(null);
  const [lastPlaySlam, setLastPlaySlam] = useState<number | null>(null);
  const [scoreArcEvent, setScoreArcEvent] = useState<ScoreArcEvent | null>(null);
  const [slamEvent, setSlamEvent] = useState<SlamEvent | null>(null);
  const [comboPulseEvent, setComboPulseEvent] = useState<ComboPulseEvent | null>(null);
  const fxNonceRef = useRef(0);
  const lastPreviewTierRef = useRef(0);
  const scoringTimersRef = useRef<number[]>([]);
  const isScoringRef = useRef(false);
  const scoringCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const jumbotronContainerRef = useRef<HTMLDivElement | null>(null);
  const pedestalContainerRef = useRef<HTMLDivElement | null>(null);

  const measureCenterNorm = (
    el: HTMLElement | null,
    fallbackX: number,
    fallbackY: number
  ): { x: number; y: number } => {
    if (!el || typeof window === 'undefined' || window.innerWidth <= 0 || window.innerHeight <= 0) {
      return { x: fallbackX, y: fallbackY };
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: fallbackX, y: fallbackY };
    }
    return {
      x: Math.max(0.05, Math.min(0.95, (rect.left + rect.width * 0.5) / window.innerWidth)),
      y: Math.max(0.05, Math.min(0.95, (rect.top + rect.height * 0.48) / window.innerHeight)),
    };
  };

  // Quarter Clear / Victory Payout Summary
  const [quarterPayout, setQuarterPayout] = useState<QuarterPayout | null>(null);

  // Shop & Pack State
  const [shopSlabs, setShopSlabs] = useState<SlabTemplate[]>([]);
  const [shopDrills, setShopDrills] = useState<string[]>([]);
  const [openingPack, setOpeningPack] = useState<{
    id: string;
    type: PackType;
    cards: CardInstance[];
    newCardIds: Set<string>;
  } | null>(null);

  const collectedCount = useMemo(
    () => MODERN_PLAYERS.reduce((acc, p) => acc + (binder[p.id] ? 1 : 0), 0),
    [binder]
  );

  const isScoring = scoring !== null;
  const quarterClearDialogRef = useRef<HTMLDivElement | null>(null);
  const victoryDialogRef = useRef<HTMLDivElement | null>(null);
  const gameOverDialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(quarterClearDialogRef, phase === 'quarter_clear' && Boolean(quarterPayout));
  useDialogFocus(victoryDialogRef, phase === 'victory');
  useDialogFocus(gameOverDialogRef, phase === 'gameover');
  const currentRival = useMemo(
    () => getRivalForRound(mode, roundIdx, dynastyRank),
    [mode, roundIdx, dynastyRank]
  );
  const overtimeRound = getOvertimeRound(mode, roundIdx);
  const currentTarget = currentRival.quarterTargets[quarter - 1];
  const activeBossModifier = quarter === 4 ? currentRival.bossModifier : null;

  // Boot-time IndexedDB hydration with 1500ms timeout & epoch guard (never overwrites IDB with empty defaults!)
  useEffect(() => {
    requestPersistentStorage();
    let cancelled = false;
    const bootEpoch = getActiveRunWriteEpoch();

    void (async () => {
      try {
        const snap = await readIdbVaultWithTimeout(1500);
        if (cancelled) return;
        idbAvailableRef.current = snap.available;
        if (snap.available) {
          if (snap.hof) {
            const cleanIdbHof = sanitizeHof(snap.hof);
            setHof((prev) => mergeHofs(prev, cleanIdbHof));
          }
          if (snap.binder) {
            const cleanIdbBinder = sanitizeBinder(snap.binder);
            setBinder((prev) => mergeBinders(prev, cleanIdbBinder));
          }
          const validIdbRun = snap.activeRun ? validateSavedRunRaw(snap.activeRun) : null;
          if (
            validIdbRun &&
            phaseRef.current === 'title' &&
            getActiveRunWriteEpoch() === bootEpoch &&
            validIdbRun.savedAt > (lastSavedRunRef.current?.savedAt ?? -1)
          ) {
            lastSavedRunRef.current = validIdbRun;
            setSavedRun(validIdbRun);
            saveActiveRun(validIdbRun, false);
          } else if (lastSavedRunRef.current !== null) {
            saveActiveRun(lastSavedRunRef.current, true);
          }
        }
      } finally {
        if (!cancelled) {
          setIdbHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // LocalStorage writes (skip mount default write so empty boot state never clobbers anything)
  useEffect(() => {
    if (!didMountHofRef.current) {
      didMountHofRef.current = true;
      return;
    }
    saveHallOfFame(hof);
  }, [hof]);

  useEffect(() => {
    if (!didMountBinderRef.current) {
      didMountBinderRef.current = true;
      return;
    }
    saveCollectionBinder(binder);
  }, [binder]);

  // IndexedDB mirror effects (explicitly gated on idbHydrated so existing localStorage-only vaults seed IDB on boot!)
  useEffect(() => {
    if (!idbHydrated || !idbAvailableRef.current) return;
    mirrorHofToIdb(hof);
  }, [hof, idbHydrated]);

  useEffect(() => {
    if (!idbHydrated || !idbAvailableRef.current) return;
    mirrorBinderToIdb(binder);
  }, [binder, idbHydrated]);

  const clearActiveRun = useCallback(() => {
    lastSavedRunRef.current = null;
    setSavedRun(null);
    clearActiveRunStorage();
  }, []);

  // Synchronous Active Run Autosave (photo-stripped < 8 KB payload, zero debounce data loss)
  useEffect(() => {
    if (isScoring) return;
    if (
      phase !== 'game' &&
      phase !== 'shop' &&
      phase !== 'quarter_clear' &&
      !(phase === 'victory' && mode === 'playoffs')
    ) {
      return;
    }
    if (deck.length === 0) return;

    const snapshot: SavedRunState = {
      version: 1,
      savedAt: Date.now(),
      phase: phase as SavedRunState['phase'],
      mode,
      dynastyRank: mode === 'playoffs' ? dynastyRank : 1,
      deck: deck.map(serializeCardForRun),
      slabIds: slabs.map((s) => s.id),
      comboLevels,
      comboPlayCounts,
      packsRippedRun,
      upgradesBoughtRun,
      cash,
      roundIdx,
      quarter,
      quarterScore,
      bestPlayThisRun,
      shopSlabIds: shopSlabs.map((s) => s.id),
      shopDrills,
      quarterPayout,
      drawUids: drawPile.map((c) => c.uid),
      handUids: hand.map((c) => c.uid),
      discardUids: discardPile.map((c) => c.uid),
      possessionsLeft,
      possessionsUsed,
      subsLeft,
      subsUsed,
      lastComboId,
      quarterPlayedComboIds,
    };

    lastSavedRunRef.current = snapshot;
    saveActiveRun(snapshot, idbHydrated && idbAvailableRef.current);
  }, [
    isScoring,
    phase,
    mode,
    dynastyRank,
    deck,
    slabs,
    comboLevels,
    comboPlayCounts,
    packsRippedRun,
    upgradesBoughtRun,
    cash,
    roundIdx,
    quarter,
    quarterScore,
    bestPlayThisRun,
    shopSlabs,
    shopDrills,
    quarterPayout,
    drawPile,
    hand,
    discardPile,
    possessionsLeft,
    possessionsUsed,
    subsLeft,
    subsUsed,
    lastComboId,
    quarterPlayedComboIds,
    idbHydrated,
  ]);

  useEffect(() => {
    sfx.setAmbientActive(phase === 'game' || phase === 'shop');
  }, [phase]);

  const clearScoringTimers = () => {
    scoringTimersRef.current.forEach((id) => window.clearTimeout(id));
    scoringTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScoringTimers();
    };
  }, []);

  const returnToTitle = useCallback(() => {
    sfx.playButtonClick('ui');
    resetConfetti();
    clearScoringTimers();
    isScoringRef.current = false;
    setScoring(null);
    setScoreArcEvent(null);
    setSlamEvent(null);
    setComboPulseEvent(null);
    setModalTab(null);
    setShowBinder(false);
    setShowRookieMaker(false);
    setShowVaultBackup(false);
    setQuarterPayout(null);
    setOpeningPack(null);
    setSavedRun(lastSavedRunRef.current);
    setPhase('title');
  }, []);

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  // Per-chunk retry epochs so retrying/cancelling one lazy modal never unmounts sibling screens (e.g. HobbyShop)
  const [shopRetryEpoch, setShopRetryEpoch] = useState(0);
  const [binderRetryEpoch, setBinderRetryEpoch] = useState(0);
  const [rookieRetryEpoch, setRookieRetryEpoch] = useState(0);
  const [deckRetryEpoch, setDeckRetryEpoch] = useState(0);
  const [packRetryEpoch, setPackRetryEpoch] = useState(0);
  const [vaultBackupRetryEpoch, setVaultBackupRetryEpoch] = useState(0);
  const refundedPackIdsRef = useRef<Set<string>>(new Set());

  const HobbyShop = useMemo(() => hobbyShopLoader.loadComponent(), [shopRetryEpoch]);
  const CollectionBinderModal = useMemo(
    () => collectionBinderLoader.loadComponent(),
    [binderRetryEpoch]
  );
  const CustomRookieModal = useMemo(() => customRookieLoader.loadComponent(), [rookieRetryEpoch]);
  const DeckAndPlaybookModal = useMemo(
    () => deckAndPlaybookLoader.loadComponent(),
    [deckRetryEpoch]
  );
  const PackRipperModal = useMemo(() => packRipperLoader.loadComponent(), [packRetryEpoch]);
  const VaultBackupModal = useMemo(
    () => vaultBackupLoader.loadComponent(),
    [vaultBackupRetryEpoch]
  );

  const handleRetryShop = useCallback(() => setShopRetryEpoch((n) => n + 1), []);
  const handleRetryBinder = useCallback(() => setBinderRetryEpoch((n) => n + 1), []);
  const handleRetryRookie = useCallback(() => setRookieRetryEpoch((n) => n + 1), []);
  const handleRetryDeck = useCallback(() => setDeckRetryEpoch((n) => n + 1), []);
  const handleRetryPack = useCallback(() => setPackRetryEpoch((n) => n + 1), []);
  const handleRetryVaultBackup = useCallback(() => setVaultBackupRetryEpoch((n) => n + 1), []);

  const toggleSound = useCallback(() => {
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    sfx.enabled = next;
    if (next) sfx.playCardSelect(true);
    setSoundOn(next);
  }, []);

  const handleOpenDeck = useCallback(() => {
    capturePendingDialogTrigger();
    sfx.playButtonClick('ui');
    setModalTab('deck');
  }, []);

  const handleOpenPlaybook = useCallback(() => {
    capturePendingDialogTrigger();
    sfx.playButtonClick('ui');
    setModalTab('playbook');
  }, []);

  const handleOpenBinder = useCallback(() => {
    capturePendingDialogTrigger();
    sfx.playButtonClick('ui');
    setShowBinder(true);
  }, []);

  const handleOpenTitleBinder = useCallback(() => {
    capturePendingDialogTrigger();
    setShowBinder(true);
  }, []);

  const handleOpenRookieMaker = useCallback(() => {
    capturePendingDialogTrigger();
    setShowRookieMaker(true);
  }, []);

  const handleOpenVaultBackup = useCallback(() => {
    capturePendingDialogTrigger();
    setShowBinder(false);
    setShowVaultBackup(true);
  }, []);

  const handleCloseVaultBackup = useCallback(() => {
    setShowVaultBackup(false);
  }, []);

  const handleRestoreVault = useCallback(
    (nextHof: HallOfFame, nextBinder: CollectionBinder) => {
      setHof(nextHof);
      setBinder(nextBinder);
    },
    []
  );

  const handleSetFranchiseStar = useCallback((playerId: string | null) => {
    setHof((prev) => ({ ...prev, franchiseStarId: playerId }));
  }, []);

  const handleCloseRookieMaker = useCallback(() => {
    setShowRookieMaker(false);
  }, []);

  const handleCloseBinder = useCallback(() => {
    setShowBinder(false);
  }, []);

  const handleCloseModalTab = useCallback(() => {
    setModalTab(null);
  }, []);

  const startQuarter = (
    activeDeck: CardInstance[],
    activeSlabs: SlabTemplate[],
    targetRoundIdx: number,
    targetQuarter: number,
    activeMode: GameMode = mode,
    activeDynastyRank: number = dynastyRank
  ) => {
    clearScoringTimers();
    isScoringRef.current = false;

    const shuffled = shuffleArray(activeDeck);
    const initialHand = shuffled.slice(0, HAND_SIZE);
    const remainingDraw = shuffled.slice(HAND_SIZE);

    const rival = getRivalForRound(activeMode, targetRoundIdx, activeDynastyRank);
    const nextOt = getOvertimeRound(activeMode, targetRoundIdx);
    if (nextOt > 0) {
      setHof((prev) =>
        nextOt > prev.bestOvertimeRound ? { ...prev, bestOvertimeRound: nextOt } : prev
      );
    }
    const hasLockdown = activeSlabs.some((s) => s.id === 'slab_lockdown');
    const hasEmbiidInDeck = activeDeck.some((c) => c.templateId === 'embiid');
    const isOkcPressQ4 =
      targetQuarter === 4 &&
      rival.bossModifier.id === 'perimeter_lock' &&
      !hasLockdown &&
      !hasEmbiidInDeck;

    const extraPoss = activeSlabs.some((s) => s.id === 'slab_sixth_man') ? 1 : 0;
    const extraSubs = activeSlabs.some((s) => s.id === 'slab_deep_bench') ? 2 : 0;
    const startingSubs = (isOkcPressQ4 ? 1 : BASE_SUBS) + extraSubs;

    setRoundIdx(targetRoundIdx);
    setQuarter(targetQuarter);
    setHand(initialHand);
    setDrawPile(remainingDraw);
    setDiscardPile([]);
    selectedUidsRef.current = [];
    setSelectedUids([]);
    setQuarterScore(0);
    setPossessionsLeft(BASE_POSSESSIONS + extraPoss);
    setPossessionsUsed(0);
    setSubsLeft(startingSubs);
    setSubsUsed(0);
    setLastComboId(null);
    setQuarterPlayedComboIds([]);
    setScoring(null);
    setLastPlaySlam(null);
    setScoreArcEvent(null);
    setSlamEvent(null);
    setComboPulseEvent(null);
    setModalTab(null);
    setShowBinder(false);
    setShowRookieMaker(false);
    setShowVaultBackup(false);
    setOpeningPack(null);
    setQuarterPayout(null);
    setPhase('game');
  };

  const handleStartGame = (selectedMode: GameMode, requestedDynastyRank = 1) => {
    resetConfetti();
    sfx.playBuzzerWin(true);
    clearActiveRun();
    const effectiveDynasty =
      selectedMode === 'playoffs'
        ? Math.max(1, Math.min(hof.highestDynastyUnlocked, Math.floor(requestedDynastyRank || 1)))
        : 1;
    const startingCash =
      selectedMode === 'playoffs' ? getDynastyStartingCash(effectiveDynasty) : 8;
    const starter = generateStarterDeck(hof.savedRookies, binder, hof.franchiseStarId ?? null);
    setBinder((prev) => recordCardsInBinder(prev, starter));
    setMode(selectedMode);
    setDynastyRank(effectiveDynasty);
    setDeck(starter);
    setSlabs([]);
    setComboLevels({});
    setComboPlayCounts({});
    setPacksRippedRun(0);
    setUpgradesBoughtRun(0);
    setCash(startingCash);
    setBestPlayThisRun(0);
    setHof((prev) => ({ ...prev, gamesPlayed: prev.gamesPlayed + 1 }));
    startQuarter(starter, [], 0, 1, selectedMode, effectiveDynasty);
  };

  const handleResumeRun = () => {
    const candidate = savedRun ?? lastSavedRunRef.current;
    if (!candidate) return;
    const hydrated = deserializeSavedRun(candidate, binder, hof.savedRookies);
    if (!hydrated) {
      clearActiveRun();
      return;
    }
    resetConfetti();
    clearScoringTimers();
    isScoringRef.current = false;
    setScoring(null);
    setLastPlaySlam(null);
    setScoreArcEvent(null);
    setSlamEvent(null);
    setComboPulseEvent(null);
    setModalTab(null);
    setShowBinder(false);
    setShowRookieMaker(false);
    setShowVaultBackup(false);
    setOpeningPack(null);

    setMode(hydrated.mode);
    setDynastyRank(hydrated.dynastyRank);
    setDeck(hydrated.deck);
    setSlabs(hydrated.slabs);
    setComboLevels(hydrated.comboLevels);
    setComboPlayCounts(hydrated.comboPlayCounts);
    setPacksRippedRun(hydrated.packsRippedRun);
    setUpgradesBoughtRun(hydrated.upgradesBoughtRun);
    setCash(hydrated.cash);
    setRoundIdx(hydrated.roundIdx);
    setQuarter(hydrated.quarter);
    setQuarterScore(hydrated.quarterScore);
    setBestPlayThisRun(hydrated.bestPlayThisRun);
    setShopSlabs(hydrated.shopSlabs);
    setShopDrills(hydrated.shopDrills);
    setQuarterPayout(hydrated.quarterPayout);
    setDrawPile(hydrated.drawPile);
    setHand(hydrated.hand);
    setDiscardPile(hydrated.discardPile);
    selectedUidsRef.current = [];
    setSelectedUids([]);
    setPossessionsLeft(hydrated.possessionsLeft);
    setPossessionsUsed(hydrated.possessionsUsed);
    setSubsLeft(hydrated.subsLeft);
    setSubsUsed(hydrated.subsUsed);
    setLastComboId(hydrated.lastComboId);
    setQuarterPlayedComboIds(hydrated.quarterPlayedComboIds);
    setPhase(hydrated.phase);
  };

  const sortedHand = useMemo(() => {
    return [...hand].sort((a, b) => {
      if (sortMode === 'rarity') {
        const diff = REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex;
        if (diff !== 0) return diff;
      }
      const posDiff = POS_ORDER[a.template.position] - POS_ORDER[b.template.position];
      if (posDiff !== 0) return posDiff;
      return b.template.basePts - a.template.basePts;
    });
  }, [hand, sortMode]);

  const selectedCards = useMemo(
    () => sortedHand.filter((c) => selectedUids.includes(c.uid)),
    [sortedHand, selectedUids]
  );

  const unplayedHandCards = useMemo(
    () => sortedHand.filter((c) => !selectedUids.includes(c.uid)),
    [sortedHand, selectedUids]
  );

  const synergyPreview = useMemo(() => {
    if (isScoring || selectedCards.length === 0) {
      return {
        combo: null,
        activeAbilityUids: new Set<string>(),
        activeSlabIds: new Set<string>(),
        willBeOnFire: false,
        bossWarning: null as string | null,
        bossCountered: false,
      };
    }
    return getActiveSynergyPreview(selectedCards, hand.length - selectedCards.length, slabs, {
      possessionIndex: possessionsUsed,
      possessionsRemainingAfterThis: Math.max(0, possessionsLeft - 1),
      subsUsedThisQuarter: subsUsed,
      activeBossModifier,
      comboLevels,
      lastComboId,
      currentCash: cash,
      packsRippedRun,
      quarterPlayedComboIds,
      upgradesBoughtRun,
      unplayedHandCards,
    });
  }, [
    isScoring,
    selectedCards,
    hand.length,
    slabs,
    possessionsUsed,
    possessionsLeft,
    subsUsed,
    activeBossModifier,
    comboLevels,
    lastComboId,
    cash,
    packsRippedRun,
    quarterPlayedComboIds,
    upgradesBoughtRun,
    unplayedHandCards,
  ]);

  const previewCombo = synergyPreview.combo;

  useEffect(() => {
    if (isScoring || !previewCombo) {
      lastPreviewTierRef.current = 0;
      return;
    }
    const tier =
      previewCombo.baseMult >= 4
        ? 4
        : previewCombo.baseMult >= 2.5
          ? 3
          : previewCombo.baseMult >= 1.5
            ? 2
            : 1;
    if (tier >= 2 && tier > lastPreviewTierRef.current) {
      sfx.playComboPreview(tier);
      setComboPulseEvent({
        nonce: ++fxNonceRef.current,
        accentHex: synergyPreview.activeAbilityUids.size > 0 ? '#34d399' : '#38bdf8',
      });
    }
    lastPreviewTierRef.current = tier;
  }, [isScoring, previewCombo, synergyPreview.activeAbilityUids.size]);

  const selectedUidsRef = useRef(selectedUids);
  selectedUidsRef.current = selectedUids;

  const toggleSelectCard = useCallback((uid: string, panPosition = 0) => {
    if (phaseRef.current !== 'game' || isScoringRef.current) return;
    const current = selectedUidsRef.current;
    const alreadySelected = current.includes(uid);
    if (!alreadySelected && current.length >= 5) return;
    const nextSelected = alreadySelected
      ? current.filter((id) => id !== uid)
      : [...current, uid];
    selectedUidsRef.current = nextSelected;
    sfx.playCardSelect(!alreadySelected, panPosition);
    setSelectedUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= 5) return prev;
      return [...prev, uid];
    });
  }, []);

  const drawPileUids = useMemo(() => new Set(drawPile.map((c) => c.uid)), [drawPile]);

  const drawReplacing = (
    needed: number,
    currentDraw: CardInstance[],
    currentDiscard: CardInstance[],
    newlyDiscarded: CardInstance[]
  ): { drawn: CardInstance[]; nextDraw: CardInstance[]; nextDiscard: CardInstance[] } => {
    let pool = [...currentDraw];
    let olderDiscard = [...currentDiscard];
    let pendingDiscard = [...newlyDiscarded];
    const drawn: CardInstance[] = [];

    for (let i = 0; i < needed; i += 1) {
      if (pool.length === 0) {
        if (olderDiscard.length > 0) {
          pool = shuffleArray(olderDiscard);
          olderDiscard = [];
        } else if (pendingDiscard.length > 0) {
          pool = shuffleArray(pendingDiscard);
          pendingDiscard = [];
        } else {
          break;
        }
      }
      const next = pool.shift();
      if (next) drawn.push(next);
    }

    return {
      drawn,
      nextDraw: pool,
      nextDiscard: [...olderDiscard, ...pendingDiscard],
    };
  };

  const handleSubstitute = () => {
    if (phase !== 'game' || isScoringRef.current || selectedUids.length === 0 || subsLeft <= 0) return;
    sfx.playSubShuffle();

    const kept = hand.filter((c) => !selectedUids.includes(c.uid));
    const subbedOut = hand.filter((c) => selectedUids.includes(c.uid));
    const { drawn, nextDraw, nextDiscard } = drawReplacing(
      subbedOut.length,
      drawPile,
      discardPile,
      subbedOut
    );

    setHand([...kept, ...drawn]);
    setDrawPile(nextDraw);
    setDiscardPile(nextDiscard);
    selectedUidsRef.current = [];
    setSelectedUids([]);
    setSubsLeft((s) => s - 1);
    setSubsUsed((u) => u + 1);
  };

  const finalizePossession = (
    played: CardInstance[],
    result: PossessionResult,
    keptHand: CardInstance[],
    nextPossLeft: number,
    startingCashBeforePlay: number
  ) => {
    // Midas Chrome permanent gilding runs at the VERY TOP before Victory / Game Over / Reshuffle branches!
    // Matches evaluatePossession's activeBaseCardsCount guard: Base cards locked out by Celtics Finals Lock do NOT gild (KD is immune).
    const hasMidasChrome = slabs.some((s) => s.id === 'slab_midas_chrome');
    const celticsLockActive =
      activeBossModifier?.id === 'chrome_championship' &&
      !slabs.some((s) => s.id === 'slab_lockdown') &&
      !played.some((c) => c.templateId === 'embiid');
    const isActiveMidasBaseCard = (c: CardInstance) =>
      c.refractor === 'base' && (!celticsLockActive || c.templateId === 'kd');
    const gildedPlayed = hasMidasChrome
      ? played.map((c) =>
          isActiveMidasBaseCard(c)
            ? {
                ...c,
                refractor: 'refractor' as const,
                serialNumber: undefined,
              }
            : c
        )
      : played;

    if (hasMidasChrome) {
      const newlyGilded = gildedPlayed.filter(
        (c, i) => isActiveMidasBaseCard(played[i]) && c.refractor === 'refractor'
      );
      if (newlyGilded.length > 0) {
        const gildedByUid = new Map(newlyGilded.map((c) => [c.uid, c]));
        setDeck((prev) => prev.map((c) => gildedByUid.get(c.uid) ?? c));
        setBinder((prev) => {
          let next = prev;
          for (const gc of newlyGilded) {
            next = recordVaultUpgradeInBinder(next, gc);
          }
          return next;
        });
      }
    }

    const newQuarterScore = quarterScore + result.totalScore;
    const cashAfterPlay = startingCashBeforePlay + result.cashEarned;
    setQuarterScore(newQuarterScore);
    setLastPlaySlam(result.totalScore);
    const haloPos = measureCenterNorm(jumbotronContainerRef.current, 0.5, 0.2);
    setSlamEvent({
      nonce: ++fxNonceRef.current,
      bigScore: result.totalScore >= 1800,
      targetX: haloPos.x,
      targetY: haloPos.y,
    });
    setLastComboId(result.combo.id);
    setQuarterPlayedComboIds((prev) =>
      prev.includes(result.combo.id) ? prev : [...prev, result.combo.id]
    );
    setComboPlayCounts((prev) => ({
      ...prev,
      [result.combo.id]: (prev[result.combo.id] ?? 0) + 1,
    }));
    if (result.cashEarned > 0) {
      setCash(cashAfterPlay);
    }

    setBestPlayThisRun((b) => Math.max(b, result.totalScore));
    setHof((prev) => ({
      ...prev,
      highScoreSinglePlay: Math.max(prev.highScoreSinglePlay, result.totalScore),
      highScoreQuarter: Math.max(prev.highScoreQuarter, newQuarterScore),
    }));

    sfx.playSwishAndSlam(result.totalScore >= 2500, result.totalScore);

    // Check Quarter Victory!
    if (newQuarterScore >= currentTarget) {
      const timerId = window.setTimeout(() => {
        isScoringRef.current = false;
        setScoring(null);
        setModalTab(null);
        setShowBinder(false);

        // Cooper Flagg run-only scaling (computed synchronously, applied functionally so Midas gilding is never clobbered!)
        const flaggUpgraded = deck.some((c) => c.templateId === 'flagg');
        if (flaggUpgraded) {
          setDeck((prev) =>
            prev.map((c) =>
              c.templateId === 'flagg'
                ? {
                    ...c,
                    bonusPermanentPts: c.bonusPermanentPts + 15,
                    runBonusPts: (c.runBonusPts ?? 0) + 15,
                  }
                : c
            )
          );
        }

        const finalRegularRoundIdx = mode === 'quick' ? 0 : PLAYOFF_RIVALS.length - 1;
        const isFinalQuarterOfRun = quarter === 4 && roundIdx === finalRegularRoundIdx;

        const baseBonus = 7 + Math.min(roundIdx, 12) * 2 + (quarter === 4 ? 4 : 0);
        const leftoverBonus = nextPossLeft * 2;
        const interestBonus = Math.min(5, Math.floor(cashAfterPlay / 5));
        const slabBonus = slabs.some((s) => s.id === 'slab_gold_case') ? 5 : 0;
        const dynastyBonus = mode === 'playoffs' ? getDynastyQuarterCashBonus(dynastyRank) : 0;
        const total = baseBonus + leftoverBonus + interestBonus + slabBonus + dynastyBonus;
        const unlockedDynastyRank =
          isFinalQuarterOfRun &&
          mode === 'playoffs' &&
          dynastyRank >= hof.highestDynastyUnlocked &&
          dynastyRank < MAX_DYNASTY_RANK
            ? dynastyRank + 1
            : undefined;

        const payout: QuarterPayout = {
          baseBonus,
          leftoverBonus,
          interestBonus,
          slabBonus,
          dynastyBonus,
          total,
          flaggUpgraded,
          ...(unlockedDynastyRank !== undefined ? { unlockedDynastyRank } : {}),
        };

        setQuarterPayout(payout);

        if (isFinalQuarterOfRun) {
          if (mode === 'quick') {
            clearActiveRun();
          }
          sfx.playBuzzerWin();
          setHof((prev) => {
            const nextBestDynasty =
              mode === 'playoffs' ? Math.max(prev.bestDynastyWon, dynastyRank) : prev.bestDynastyWon;
            const nextHighestUnlocked =
              mode === 'playoffs' &&
              dynastyRank >= prev.highestDynastyUnlocked &&
              dynastyRank < MAX_DYNASTY_RANK
                ? dynastyRank + 1
                : prev.highestDynastyUnlocked;
            return {
              ...prev,
              championshipsWon: prev.championshipsWon + 1,
              bestDynastyWon: nextBestDynasty,
              highestDynastyUnlocked: nextHighestUnlocked,
            };
          });
          fireConfetti({
            particleCount: 160,
            spread: 110,
            origin: { y: 0.45 },
            colors: ['#fef08a', '#fbbf24', '#38bdf8', '#e879f9'],
          });
          setPhase('victory');
          return;
        }

        setCash((c) => c + total);
        sfx.playBuzzerWin();
        fireConfetti({
          particleCount: 70,
          spread: 75,
          origin: { y: 0.5 },
          colors: ['#fbbf24', '#38bdf8', '#34d399'],
        });
        setPhase('quarter_clear');
      }, 720);
      scoringTimersRef.current.push(timerId);
      return;
    }

    // Check Quarter Defeat
    if (nextPossLeft <= 0) {
      const timerId = window.setTimeout(() => {
        isScoringRef.current = false;
        setScoring(null);
        setModalTab(null);
        setShowBinder(false);
        clearActiveRun();
        sfx.playGameOverBuzzer();
        setPhase('gameover');
      }, 820);
      scoringTimersRef.current.push(timerId);
      return;
    }

    // Continue Quarter
    const timerId = window.setTimeout(() => {
      const cardsNeeded = Math.max(0, HAND_SIZE + result.extraDraw - keptHand.length);
      const { drawn, nextDraw, nextDiscard } = drawReplacing(
        cardsNeeded,
        drawPile,
        discardPile,
        gildedPlayed
      );
      setHand([...keptHand, ...drawn]);
      setDrawPile(nextDraw);
      setDiscardPile(nextDiscard);
      isScoringRef.current = false;
      setScoring(null);
    }, 680);
    scoringTimersRef.current.push(timerId);
  };

  const handleRunPlay = () => {
    if (phase !== 'game' || isScoringRef.current || selectedCards.length === 0 || possessionsLeft <= 0) return;

    isScoringRef.current = true;
    sfx.playButtonClick('primary');
    setModalTab(null);
    setShowBinder(false);
    const played = [...selectedCards];
    const keptHand = hand.filter((c) => !selectedUids.includes(c.uid));
    const nextPossLeft = possessionsLeft - 1;
    const cashSnapshot = cash;

    const result = evaluatePossession(played, keptHand.length, slabs, {
      possessionIndex: possessionsUsed,
      possessionsRemainingAfterThis: nextPossLeft,
      subsUsedThisQuarter: subsUsed,
      activeBossModifier,
      comboLevels,
      lastComboId,
      currentCash: cashSnapshot,
      packsRippedRun,
      quarterPlayedComboIds,
      upgradesBoughtRun,
      unplayedHandCards: keptHand,
    });

    setHand(keptHand);
    selectedUidsRef.current = [];
    setSelectedUids([]);
    setPossessionsLeft(nextPossLeft);
    setPossessionsUsed((p) => p + 1);
    setScoring({ played, result, stepIdx: 0 });
    setLastPlaySlam(null);

    clearScoringTimers();
    const stepDelay =
      result.steps.length > 22
        ? Math.max(90, Math.floor(4200 / result.steps.length))
        : result.steps.length > 12
          ? 190
          : 250;
    const initialOffset = 110; // Let primary button click settle before step 0 harmonic tick
    result.steps.forEach((step, idx) => {
      const id = window.setTimeout(() => {
        setScoring((prev) => (prev ? { ...prev, stepIdx: idx } : null));
        const haloPos = measureCenterNorm(jumbotronContainerRef.current, 0.5, 0.2);
        const cardEl = step.sourceUid ? scoringCardRefs.current[step.sourceUid] : null;
        const cardIdx = step.sourceUid
          ? played.findIndex((c) => c.uid === step.sourceUid)
          : -1;
        const fallbackX =
          cardIdx >= 0
            ? played.length > 1
              ? 0.2 + (cardIdx / (played.length - 1)) * 0.6
              : 0.5
            : step.sourceType === 'slab'
              ? 0.82
              : 0.5;
        const fallbackY = step.sourceType === 'slab' ? 0.16 : 0.62;
        const originPos =
          step.sourceType === 'slab'
            ? measureCenterNorm(pedestalContainerRef.current, fallbackX, fallbackY)
            : measureCenterNorm(cardEl, fallbackX, fallbackY);
        const pan = (originPos.x - 0.5) * 1.3;

        sfx.playScoreTick(idx, step.accent, pan);
        setScoreArcEvent({
          nonce: ++fxNonceRef.current,
          originX: originPos.x,
          originY: originPos.y,
          targetX: haloPos.x,
          targetY: haloPos.y,
          accentHex: stepAccentToHex(step.accent),
        });
      }, initialOffset + idx * stepDelay);
      scoringTimersRef.current.push(id);
    });

    const finishId = window.setTimeout(() => {
      finalizePossession(played, result, keptHand, nextPossLeft, cashSnapshot);
    }, initialOffset + result.steps.length * stepDelay + 220);
    scoringTimersRef.current.push(finishId);
  };

  const nextQuarterInfo = useMemo(() => {
    if (quarter < 4) {
      return { nextRoundIdx: roundIdx, nextQuarter: quarter + 1 };
    }
    return {
      nextRoundIdx: roundIdx + 1,
      nextQuarter: 1,
    };
  }, [quarter, roundIdx]);

  const favoredDrillIds = useMemo(
    () => Array.from(new Set([...Object.keys(comboLevels), ...Object.keys(comboPlayCounts)])),
    [comboLevels, comboPlayCounts]
  );

  const okcRepeatPenaltyActive =
    activeBossModifier?.id === 'perimeter_lock' &&
    !slabs.some((s) => s.id === 'slab_lockdown');

  const enterHobbyShop = () => {
    if (phase !== 'quarter_clear') return;
    resetConfetti();
    sfx.playCashRegister();
    setQuarterPayout(null);
    setModalTab(null);
    setShowBinder(false);
    setShopSlabs(rollShopSlabs(slabs, 3));
    setShopDrills(rollShopDrills(3, favoredDrillIds));
    setPhase('shop');
  };

  const handleEnterEndless = () => {
    if (phase !== 'victory' || mode !== 'playoffs') return;
    resetConfetti();
    sfx.playCashRegister();
    if (quarterPayout) {
      setCash((c) => c + quarterPayout.total);
    }
    setQuarterPayout(null);
    setModalTab(null);
    setShowBinder(false);
    setShopSlabs(rollShopSlabs(slabs, 3));
    setShopDrills(rollShopDrills(3, favoredDrillIds));
    setPhase('shop');
  };

  const handleBuyPack = (packType: PackType) => {
    if (phase !== 'shop' || openingPack !== null) return;
    const config = PACK_CONFIGS[packType];
    if (cash < config.price) return;
    capturePendingDialogTrigger();
    sfx.playCashRegister();
    setCash((c) => c - config.price);
    const ownedIds = new Set(Object.keys(binder));
    const rolled = generatePackCards(packType, ownedIds, binder);
    const newCardIds = new Set(
      rolled.filter((c) => !c.template.isCustom && !ownedIds.has(c.templateId)).map((c) => c.templateId)
    );
    // Defer binder / packsRipped / Hall of Fame commits until handleConfirmDraft so cancelled/failed chunk loads never leak stats
    setOpeningPack({ id: `${Date.now()}_${rolled[0]?.uid ?? packType}`, type: packType, cards: rolled, newCardIds });
    setPhase('pack_open');
  };

  const handleConfirmDraft = (selectedDraft: CardInstance[]) => {
    if (phase !== 'pack_open' || !openingPack) return;
    const rolled = openingPack.cards;
    setPacksRippedRun((n) => n + 1);
    setBinder((prev) => recordCardsInBinder(prev, rolled));
    const supers = rolled
      .filter((c) => c.refractor === 'superfractor')
      .map((c) => c.template.name);
    setHof((prev) => ({
      ...prev,
      packsRipped: prev.packsRipped + 1,
      superfractorsPulled: supers.length
        ? Array.from(new Set([...prev.superfractorsPulled, ...supers]))
        : prev.superfractorsPulled,
    }));
    setDeck((prev) => [...prev, ...selectedDraft]);
    setOpeningPack(null);
    setPhase('shop');
  };

  const handleBuySlab = (slab: SlabTemplate) => {
    if (phase !== 'shop') return;
    if (
      cash < slab.price ||
      slabs.length >= MAX_SLABS ||
      slabs.some((s) => s.id === slab.id) ||
      !shopSlabs.some((s) => s.id === slab.id)
    ) {
      return;
    }
    sfx.playCashRegister();
    setCash((c) => c - slab.price);
    setSlabs((prev) => [...prev, slab]);
    setShopSlabs((prev) => prev.filter((s) => s.id !== slab.id));
  };

  const handleBuyDrill = (comboId: string) => {
    if (phase !== 'shop') return;
    if (cash < DRILL_COST || !shopDrills.includes(comboId)) return;
    sfx.playCardReveal(4);
    setCash((c) => c - DRILL_COST);
    setUpgradesBoughtRun((u) => u + 1);
    setComboLevels((prev) => ({
      ...prev,
      [comboId]: (prev[comboId] ?? 1) + 1,
    }));
    setShopDrills((prev) => prev.filter((id) => id !== comboId));
  };

  const handleSellSlab = (slabId: string) => {
    if (phase !== 'shop') return;
    const found = slabs.find((s) => s.id === slabId);
    if (!found) return;
    sfx.playCashRegister();
    setCash((c) => c + Math.max(3, Math.floor(found.price / 2)));
    setSlabs((prev) => prev.filter((s) => s.id !== slabId));
  };

  const handleMoveSlab = (slabId: string, delta: -1 | 1) => {
    if (phase !== 'shop') return;
    setSlabs((prev) => {
      const idx = prev.findIndex((s) => s.id === slabId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleRerollSlabs = () => {
    if (phase !== 'shop') return;
    if (cash < REROLL_COST) return;
    sfx.playSubShuffle();
    setCash((c) => c - REROLL_COST);
    setShopSlabs(rollShopSlabs(slabs, 3));
    setShopDrills(rollShopDrills(3, favoredDrillIds));
  };

  const handleUpgradeCard = (cardUid: string) => {
    if (phase !== 'shop') return;
    const target = deck.find((c) => c.uid === cardUid);
    if (!target) return;
    const nextTier = getNextRefractorTier(target.refractor);

    const persistCardUpgrade = (updatedCard: CardInstance) => {
      if (updatedCard.template.isCustom) {
        const paidPts = Math.max(
          0,
          updatedCard.bonusPermanentPts - (updatedCard.runBonusPts ?? 0)
        );
        const prestige = Math.max(0, Math.floor(updatedCard.prestigeLevel ?? 0));
        setHof((prev) => ({
          ...prev,
          savedRookies: prev.savedRookies.map((rc) => {
            if (!rc.id || rc.id !== updatedCard.templateId) return rc;
            const prevTier = rc.bestRefractor ?? 'prism';
            const nextBestTier =
              REFRACTORS[updatedCard.refractor].tierIndex > REFRACTORS[prevTier].tierIndex
                ? updatedCard.refractor
                : prevTier;
            return {
              ...rc,
              bestRefractor: nextBestTier,
              bestBonusPts: Math.max(rc.bestBonusPts ?? 0, paidPts),
              bestPrestigeLevel: Math.max(rc.bestPrestigeLevel ?? 0, prestige),
            };
          }),
        }));
      } else {
        setBinder((prev) => recordVaultUpgradeInBinder(prev, updatedCard));
      }
    };

    if (!nextTier) {
      const currentPrestige = target.prestigeLevel ?? 0;
      const cost = getPrestigeCost(currentPrestige);
      if (cash < cost) return;

      const prestigedCard: CardInstance = {
        ...target,
        prestigeLevel: currentPrestige + 1,
        bonusPermanentPts: target.bonusPermanentPts + PRESTIGE_PTS_BONUS,
      };
      setCash((c) => c - cost);
      setUpgradesBoughtRun((u) => u + 1);
      setDeck((prev) => prev.map((card) => (card.uid === cardUid ? prestigedCard : card)));
      persistCardUpgrade(prestigedCard);
      sfx.playCardReveal(7);
      fireConfetti({
        particleCount: 45,
        spread: 60,
        origin: { y: 0.55 },
        colors: ['#fef08a', '#fbbf24', '#38bdf8'],
      });
      return;
    }

    const cost = REFRACTORS[target.refractor].upgradeCost;
    if (cash < cost) return;

    const newSerial = rollSerialNumber(nextTier);
    const upgradedCard: CardInstance = {
      ...target,
      refractor: nextTier,
      serialNumber: newSerial,
      bonusPermanentPts: target.bonusPermanentPts + FOIL_LAB_PTS_BONUS,
    };
    setCash((c) => c - cost);
    setUpgradesBoughtRun((u) => u + 1);
    setDeck((prev) => prev.map((card) => (card.uid === cardUid ? upgradedCard : card)));
    persistCardUpgrade(upgradedCard);

    sfx.playCardReveal(REFRACTORS[nextTier].tierIndex);
    if (nextTier === 'superfractor') {
      fireConfetti({
        particleCount: 110,
        spread: 90,
        origin: { y: 0.5 },
        colors: ['#fef08a', '#fbbf24', '#ffffff'],
      });
      setHof((prev) => ({
        ...prev,
        superfractorsPulled: Array.from(
          new Set([...prev.superfractorsPulled, target.template.name])
        ),
      }));
    }
  };

  const handleCutCard = (cardUid: string, cost: number) => {
    if (phase !== 'shop') return;
    if (cash < cost || deck.length <= MIN_DECK_SIZE) return;
    if (!deck.some((c) => c.uid === cardUid)) return;
    sfx.playSubShuffle();
    setCash((c) => c - cost);
    setDeck((prev) => prev.filter((c) => c.uid !== cardUid));
  };

  const handleSaveCustomRookie = (rc: CustomRookieConfig) => {
    sfx.playCardReveal(5);
    setHof((prev) => addSavedRookie(prev, rc));
  };

  const handleRemoveCustomRookie = (idx: number) => {
    sfx.playCardSelect(false);
    setHof((prev) => removeSavedRookie(prev, idx));
  };

  const currentStep: ScoreStep | null = scoring
    ? scoring.result.steps[Math.min(scoring.stepIdx, scoring.result.steps.length - 1)] ?? null
    : null;

  useEffect(() => {
    if (!isScoring || !currentStep?.sourceUid) return;
    const el = scoringCardRefs.current[currentStep.sourceUid];
    if (!el) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [isScoring, currentStep?.sourceUid]);

  const progressPct = Math.min(100, Math.round((quarterScore / currentTarget) * 100));

  // === RENDER SCREENS ===
  if (phase === 'title') {
    const isTitleOverlayOpen = showRookieMaker || showBinder || showVaultBackup;
    return (
      <>
        <div inert={isTitleOverlayOpen || undefined} aria-hidden={isTitleOverlayOpen || undefined}>
          <TitleScreen
            hof={hof}
            binder={binder}
            collectedCount={collectedCount}
            savedRun={savedRun}
            soundOn={soundOn}
            paused={isTitleOverlayOpen}
            onToggleSound={toggleSound}
            onStartGame={handleStartGame}
            onResumeRun={handleResumeRun}
            onOpenRookieMaker={handleOpenRookieMaker}
            onOpenBinder={handleOpenTitleBinder}
            onOpenVaultBackup={handleOpenVaultBackup}
          />
        </div>
        {showRookieMaker && (
          <LazyBoundary
            kind="modal"
            label="Custom Rookie Maker"
            onDismiss={handleCloseRookieMaker}
            onRetry={handleRetryRookie}
            resetKey={`rookie_${rookieRetryEpoch}`}
          >
            <CustomRookieModal
              savedRookies={hof.savedRookies}
              onSaveRookie={handleSaveCustomRookie}
              onRemoveRookie={handleRemoveCustomRookie}
              onClose={handleCloseRookieMaker}
            />
          </LazyBoundary>
        )}
        {showBinder && (
          <LazyBoundary
            kind="modal"
            label="Set Binder"
            onDismiss={handleCloseBinder}
            onRetry={handleRetryBinder}
            resetKey={`binder_${binderRetryEpoch}`}
          >
            <CollectionBinderModal
              binder={binder}
              franchiseStarId={hof.franchiseStarId ?? null}
              onSetFranchiseStar={handleSetFranchiseStar}
              onOpenVaultBackup={handleOpenVaultBackup}
              onClose={handleCloseBinder}
            />
          </LazyBoundary>
        )}
        {showVaultBackup && (
          <LazyBoundary
            kind="modal"
            label="Vault Backup"
            onDismiss={handleCloseVaultBackup}
            onRetry={handleRetryVaultBackup}
            resetKey={`vault_backup_${vaultBackupRetryEpoch}`}
          >
            <VaultBackupModal
              hof={hof}
              binder={binder}
              onRestoreVault={handleRestoreVault}
              onClose={handleCloseVaultBackup}
            />
          </LazyBoundary>
        )}
      </>
    );
  }

  if (phase === 'shop' || phase === 'pack_open') {
    const nextRival = getRivalForRound(mode, nextQuarterInfo.nextRoundIdx, dynastyRank);
    const nextOvertimeRound = getOvertimeRound(mode, nextQuarterInfo.nextRoundIdx);
    const isPackOverlayOpen = phase === 'pack_open' && openingPack !== null;
    const handleDismissFailedPack = () => {
      if (openingPack && !refundedPackIdsRef.current.has(openingPack.id)) {
        refundedPackIdsRef.current.add(openingPack.id);
        setCash((c) => c + PACK_CONFIGS[openingPack.type].price);
      }
      setOpeningPack(null);
      setPhase('shop');
    };
    return (
      <>
        <div inert={isPackOverlayOpen || undefined} aria-hidden={isPackOverlayOpen || undefined}>
          <LazyBoundary
            kind="screen"
            label="Hobby Shop"
            onRetry={handleRetryShop}
            resetKey={`shop_${shopRetryEpoch}`}
          >
            <HobbyShop
              cash={cash}
              deck={deck}
              slabs={slabs}
              shopSlabs={shopSlabs}
              shopDrills={shopDrills}
              comboLevels={comboLevels}
              nextRival={nextRival}
              nextQuarter={nextQuarterInfo.nextQuarter}
              nextOvertimeRound={nextOvertimeRound}
              paused={isPackOverlayOpen}
              onBuyPack={handleBuyPack}
              onBuySlab={handleBuySlab}
              onBuyDrill={handleBuyDrill}
              onSellSlab={handleSellSlab}
              onMoveSlab={handleMoveSlab}
              onRerollSlabs={handleRerollSlabs}
              onUpgradeCard={handleUpgradeCard}
              onCutCard={handleCutCard}
              onContinue={() => {
                if (phase !== 'shop') return;
                resetConfetti();
                startQuarter(
                  deck,
                  slabs,
                  nextQuarterInfo.nextRoundIdx,
                  nextQuarterInfo.nextQuarter,
                  mode,
                  dynastyRank
                );
              }}
            />
          </LazyBoundary>
        </div>
        {isPackOverlayOpen && openingPack && (
          <LazyBoundary
            kind="modal"
            label="Pack Break"
            onDismiss={handleDismissFailedPack}
            onRetry={handleRetryPack}
            resetKey={`pack_${openingPack.id}_${packRetryEpoch}`}
          >
            <PackRipperModal
              key={openingPack.id}
              packType={openingPack.type}
              cards={openingPack.cards}
              newCardIds={openingPack.newCardIds}
              onConfirmDraft={handleConfirmDraft}
            />
          </LazyBoundary>
        )}
      </>
    );
  }

  const isCourtBlocked = phase !== 'game' || modalTab !== null || showBinder;
  const activeStageAccentHex =
    isScoring && currentStep
      ? stepAccentToHex(currentStep.accent)
      : synergyPreview.activeAbilityUids.size > 0
        ? '#34d399'
        : previewCombo
          ? '#38bdf8'
          : '#f5c969';

  return (
    <div className="relative court-viewport-lock screen-safe arena-court-bg flex flex-col select-none">
      {/* === LAYER 0 & 1: REAL-TIME 3D WEBGL2 CHAMPIONSHIP VAULT ARENA, VOLUMETRIC SPOTLIGHTS, BOKEH & SCORE ARCS === */}
      <Arena3DStage
        mode="court"
        intense={isScoring}
        synergyActive={!isScoring && synergyPreview.activeAbilityUids.size > 0}
        bossActive={Boolean(activeBossModifier)}
        accentHex={activeStageAccentHex}
        progressRatio={progressPct / 100}
        paused={isCourtBlocked}
        scoreArcEvent={scoreArcEvent}
        slamEvent={slamEvent}
        comboPulseEvent={comboPulseEvent}
      />

      {/* === LAYER 2: FULL-BLEED 3D FLOATING ARENA INTERFACE (ZERO DASHBOARD BOXES) === */}
      <div
        inert={isCourtBlocked || undefined}
        aria-hidden={isCourtBlocked || undefined}
        data-stage-paused={isCourtBlocked ? 'true' : undefined}
        className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between px-2 sm:px-4 pb-1 sm:pb-2 gap-1 sm:gap-2 lg:gap-2.5"
      >
        {/* TOP ARENA SKYLINE: FLOATING SMOKED-GLASS PLAQUE + SUSPENDED 3D HALO BOARD + 3D BRASS SLAB PEDESTAL */}
        {/* Portrait Phone & iPad (< lg): Plaque full-width above side-by-side Halo Jumbotron (7) + Full 3D Brass Pedestal (5); iPad Landscape & Desktop (lg+): 3-col 4/4/4 */}
        <div className="grid grid-cols-12 gap-x-1.5 gap-y-1 sm:gap-2.5 lg:gap-4 items-center lg:items-start pt-0.5 lg:pt-0 shrink-0">
          {/* Left Flank: Floating Smoked-Glass Matchup Plaque & Translucent Utility Pills */}
          <div className="col-span-12 lg:col-span-4 lg:pt-4">
            <MatchupPlaque
              rival={currentRival}
              quarter={quarter}
              target={currentTarget}
              progressPct={progressPct}
              cash={cash}
              drawCount={drawPile.length}
              deckCount={deck.length}
              collectedCount={collectedCount}
              soundOn={soundOn}
              isScoring={isScoring}
              activeBossModifier={activeBossModifier}
              onOpenDeck={handleOpenDeck}
              onOpenPlaybook={handleOpenPlaybook}
              onOpenBinder={handleOpenBinder}
              onToggleSound={toggleSound}
              onReturnTitle={returnToTitle}
            />
          </div>

          {/* Center Hero: Variation B Sculpted 3D Carbon-Fiber Arena Halo Jumbotron */}
          <div ref={jumbotronContainerRef} className="col-span-7 lg:col-span-4 flex items-start justify-center">
            <ArenaHaloJumbotron
              score={quarterScore}
              target={currentTarget}
              quarter={quarter}
              isScoring={isScoring}
              lastPlaySlam={lastPlaySlam}
            />
          </div>

          {/* Right Flank: Full 3D Illuminated Brushed-Brass & Frosted Acrylic Slab Pedestal (Always Visible!) */}
          <div ref={pedestalContainerRef} className="col-span-5 lg:col-span-4 lg:pt-2">
            <SlabPedestal
              slabs={slabs}
              maxSlabs={MAX_SLABS}
              activeSlabIds={isScoring ? EMPTY_SLAB_IDS : synergyPreview.activeSlabIds}
              pulsingSlabId={
                currentStep?.sourceType === 'slab' ? currentStep.sourceUid ?? null : null
              }
            />
          </div>
        </div>

        {/* OPEN CENTER COURT: FLOATING SMOKED-GLASS COMBO BANNER DIRECTLY OVER INLAID BRASS HALFCOURT */}
        <div
          className={`relative flex-1 flex flex-col items-center justify-center ${
            isScoring ? 'py-0 sm:py-0.5' : 'py-0.5 sm:py-1.5'
          }`}
        >
          <CenterComboBanner
            scoringCombo={scoring ? scoring.result.combo : null}
            currentStep={currentStep}
            previewCombo={previewCombo}
            willBeOnFire={synergyPreview.willBeOnFire}
            bossCountered={synergyPreview.bossCountered}
            bossWarning={synergyPreview.bossWarning}
            activeAbilityCount={synergyPreview.activeAbilityUids.size}
            activeSlabCount={synergyPreview.activeSlabIds.size}
            lastPlaySlam={lastPlaySlam}
            lastComboId={lastComboId}
          />

          {/* Active Scoring Lineup Cards Popping Directly Onto the Lacquered Hardwood */}
          {scoring && scoring.played.length > 0 && (
            <div className="relative z-10 w-full overflow-x-auto no-scrollbar lg:overflow-visible">
              <div className="mx-auto w-fit flex flex-nowrap lg:flex-wrap items-center justify-center gap-x-2.5 gap-y-12 pt-[72px] sm:pt-[74px] xl:pt-[76px] pb-1.5 sm:pb-2 px-9 lg:px-0">
                {scoring.played.map((card) => {
                  const isHighlighted = currentStep?.sourceUid === card.uid;
                  return (
                    <div
                      key={card.uid}
                      ref={(el) => {
                        scoringCardRefs.current[card.uid] = el;
                      }}
                      className={`relative shrink-0 animate-card-pop ${
                        isHighlighted ? 'z-30' : 'z-10'
                      }`}
                    >
                      <ChromeCard
                        card={card}
                        compact
                        highlighting={isHighlighted}
                        scorePopKey={isHighlighted ? scoring.stepIdx : undefined}
                        scorePopText={
                          isHighlighted ? formatStepPopText(currentStep) : undefined
                        }
                        badgeText={
                          isHighlighted
                            ? currentStep.sourceType === 'rival'
                              ? 'LOCKED!'
                              : currentStep.sourceType === 'refractor'
                                ? 'FOIL!'
                                : currentStep.sourceType === 'ability'
                                  ? 'ABILITY!'
                                  : 'SCORING!'
                            : undefined
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* === CONCEPT 1 COURTSIDE FLOATING CONTROLS & SCULPTED BRUSHED-GUNMETAL CARD DOCK === */}
        <div className="flex flex-col gap-0.5 sm:gap-2.5 shrink-0">
          {/* Floating Equal-Height Controls Directly Over the Lacquered Hardwood */}
          {!isScoring && (
            <div className="relative z-30 flex flex-wrap items-center justify-center gap-1.5 sm:gap-3">
              {/* Desktop Left / Mobile Secondary: Stacked Variation B Smoked-Glass Counter Pills */}
              <div className="order-2 sm:order-1 flex items-center gap-1.5 sm:gap-2">
                <div className="vault-pill h-8 sm:h-12 flex flex-col items-center justify-center rounded-full px-2.5 sm:px-4">
                  <span className="text-[7px] sm:text-[8.5px] font-hud font-bold uppercase tracking-wider text-slate-300 leading-none">
                    Possessions
                  </span>
                  <span className="font-display text-xs sm:text-base text-amber-300 leading-tight tabular-nums">
                    {possessionsLeft}
                  </span>
                </div>
                <div className="vault-pill h-8 sm:h-12 flex flex-col items-center justify-center rounded-full px-2.5 sm:px-4">
                  <span className="text-[7px] sm:text-[8.5px] font-hud font-bold uppercase tracking-wider text-slate-300 leading-none">
                    Subs
                  </span>
                  <span className="font-display text-xs sm:text-base text-cyan-300 leading-tight tabular-nums">
                    {subsLeft}
                  </span>
                </div>
              </div>

              {/* Center Hero Physical Machined Double-Bevel Gold RUN PLAY! & Sapphire-Cyan SUB OUT (Equal Height) */}
              <div className="order-1 sm:order-2 flex items-center justify-center gap-2 sm:gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={selectedCards.length === 0 || possessionsLeft <= 0}
                  onClick={handleRunPlay}
                  className={`h-10 sm:h-12 flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3.5 sm:px-8 font-display text-[13px] sm:text-base tracking-wide whitespace-nowrap transition-all ${
                    selectedCards.length > 0 && possessionsLeft > 0
                      ? 'btn-bevel-gold btn-ready-sheen cursor-pointer'
                      : 'btn-bevel-disabled cursor-not-allowed'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                  <span>RUN PLAY! ({selectedCards.length}/5)</span>
                </button>

                <button
                  type="button"
                  disabled={selectedCards.length === 0 || subsLeft <= 0}
                  onClick={handleSubstitute}
                  className={`h-10 sm:h-12 flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl px-3.5 sm:px-7 font-display text-[13px] sm:text-base tracking-wide uppercase whitespace-nowrap transition-all ${
                    selectedCards.length > 0 && subsLeft > 0
                      ? 'btn-bevel-cyan cursor-pointer'
                      : 'btn-bevel-disabled cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>SUB OUT ({selectedCards.length})</span>
                </button>
              </div>

              {/* Desktop Right / Mobile Secondary: Smoked-Glass Sort & Clear Pills */}
              <div className="order-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    sfx.playButtonClick('ui');
                    setSortMode((m) => (m === 'position' ? 'rarity' : 'position'));
                  }}
                  className="vault-pill h-8 sm:h-12 flex items-center gap-1.5 rounded-full hover:brightness-125 px-2.5 sm:px-4 text-[9.5px] sm:text-[11px] font-hud font-bold uppercase tracking-wider text-slate-100 cursor-pointer transition-all"
                >
                  <ArrowUpDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300" />
                  Sort: {sortMode === 'position' ? 'POS' : 'CHROME'}
                </button>
                {selectedUids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playCardSelect(false);
                      selectedUidsRef.current = [];
                      setSelectedUids([]);
                    }}
                    className="vault-pill h-8 sm:h-12 rounded-full hover:brightness-125 px-2.5 sm:px-4 text-[9.5px] sm:text-[11px] font-hud font-bold uppercase tracking-wider text-slate-200 hover:text-white cursor-pointer transition-all"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Sculpted Brushed-Gunmetal Card Dock — Collapses cleanly into a sleek live status rail during scoring playback */}
          {isScoring ? (
            <div className="gunmetal-rail-dock relative rounded-t-[20px] rounded-b-xl px-3 sm:px-6 h-10 sm:h-12 flex items-center justify-between gap-1.5 sm:gap-3 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-10 top-1.5 h-[2px] rounded-full opacity-65"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(255,236,192,0.55) 28%, rgba(125,211,252,0.48) 72%, transparent 100%)',
                }}
                aria-hidden="true"
              />
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)] animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span className="font-hud text-[9px] sm:text-xs font-bold uppercase tracking-[0.14em] sm:tracking-[0.2em] text-amber-200 truncate">
                  LIVE PLAY • {scoring?.played.length ?? 0} ON COURT
                </span>
              </div>
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <span className="vault-pill rounded-full px-2 sm:px-3 py-0.5 sm:py-1 font-hud text-[9px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  POSS <strong className="text-amber-300 font-display">{possessionsLeft}</strong>
                </span>
                <span className="vault-pill rounded-full px-2 sm:px-3 py-0.5 sm:py-1 font-hud text-[9px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  SUBS <strong className="text-cyan-300 font-display">{subsLeft}</strong>
                </span>
                <span className="inline-flex vault-pill rounded-full px-2 sm:px-3 py-0.5 sm:py-1 font-hud text-[9px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  BENCH {sortedHand.length}
                </span>
              </div>
              <div
                className="gunmetal-front-lip pointer-events-none absolute inset-x-1 sm:inset-x-3 bottom-0 z-20 h-2 rounded-b-xl rounded-t-xs"
                aria-hidden="true"
              />
            </div>
          ) : (
            <div className="relative">
              {/* Wide Chamfered Gunmetal Dock Chassis behind lower card bases */}
              <div
                className="gunmetal-rail-dock pointer-events-none absolute inset-x-0 sm:inset-x-1 bottom-0 h-[66px] sm:h-[90px] rounded-t-[24px] sm:rounded-t-[26px] rounded-b-xl overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className="absolute inset-x-10 top-2.5 h-[2px] rounded-full opacity-60"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(255,236,192,0.55) 28%, rgba(125,211,252,0.48) 72%, transparent 100%)',
                  }}
                />
              </div>

              {/* Single-Row Card Track (fits 7 cards cleanly at 1024/1280/1440; left-aligned snap-start on iPhone; clears lifted emerald halo) */}
              <div className="relative z-10 overflow-x-auto no-scrollbar snap-x snap-proximity scroll-pl-3">
                <div className="mx-auto w-fit flex flex-nowrap items-end gap-x-2 lg:gap-x-1.5 xl:gap-x-2.5 pt-11 2xl:pt-12 pb-2.5 sm:pb-3 2xl:pb-4 px-3 sm:px-4 lg:px-2 xl:px-6">
                  {sortedHand.map((card, idx) => {
                    const count = sortedHand.length;
                    const centerOffset = idx - (count - 1) / 2;
                    const fanAngleDeg = count >= 3 ? centerOffset * 0.52 : 0;
                    const fanOffsetY = count >= 3 ? Math.round(centerOffset * centerOffset * 0.45) : 0;
                    const panPosition = count > 1 ? (idx / (count - 1) - 0.5) * 1.1 : 0;
                    return (
                      <div key={card.uid} className="shrink-0 snap-start">
                        <ChromeCard
                          card={card}
                          selected={selectedUids.includes(card.uid)}
                          abilityActive={synergyPreview.activeAbilityUids.has(card.uid)}
                          disabled={isScoring}
                          fanAngleDeg={fanAngleDeg}
                          fanOffsetY={fanOffsetY}
                          panPosition={panPosition}
                          onSelectCard={toggleSelectCard}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Low-Profile Foreground Anodized Cradle Lip hugging the bottom edge without blocking ability text */}
              <div
                className="gunmetal-front-lip pointer-events-none absolute inset-x-1 sm:inset-x-3 bottom-0 z-20 h-2.5 rounded-b-xl rounded-t-xs"
                aria-hidden="true"
              />
            </div>
          )}
        </div>
      </div>

      {/* === QUARTER CLEAR OVERLAY === */}
      {phase === 'quarter_clear' && quarterPayout && (
        <div
          ref={quarterClearDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Quarter Victory"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/85 backdrop-blur-md modal-safe-backdrop overflow-y-auto outline-none"
        >
          <div className="vault-glass my-auto w-full max-w-md rounded-2xl border-2 border-amber-300/60 p-6 text-center shadow-[0_0_70px_rgba(251,191,36,0.3)] animate-card-pop">
            <div className="text-4xl mb-2">🏀🔥</div>
            <div className="text-xs font-hud font-bold uppercase tracking-[0.25em] text-cyan-300">
              {overtimeRound > 0 ? `OVERTIME ${overtimeRound} • ` : ''}
              {currentRival.name} • QUARTER {quarter}
            </div>
            <h2 className="font-display text-3xl bg-gradient-to-r from-amber-200 via-white to-emerald-300 bg-clip-text text-transparent mt-1">
              QUARTER VICTORY!
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              You crushed the target with{' '}
              <strong
                className="text-amber-300 tabular-nums"
                title={`${quarterScore.toLocaleString()} PTS`}
              >
                {quarterScore >= 10_000_000
                  ? formatCompactScore(quarterScore)
                  : quarterScore.toLocaleString()}{' '}
                PTS
              </strong>
              !
            </p>

            <div className="mt-5 rounded-xl border border-amber-200/15 bg-black/55 p-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Quarter Win Payout</span>
                <span className="font-hud font-bold text-emerald-300">
                  +${quarterPayout.baseBonus}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Unused Possessions Bonus</span>
                <span className="font-hud font-bold text-emerald-300">
                  +${quarterPayout.leftoverBonus}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Banked Cash Interest ($1 / $5 saved)</span>
                <span className="font-hud font-bold text-emerald-300">
                  +${quarterPayout.interestBonus}
                </span>
              </div>
              {quarterPayout.slabBonus > 0 && (
                <div className="flex justify-between text-slate-300">
                  <span>Hobby Box Case Slab</span>
                  <span className="font-hud font-bold text-emerald-300">
                    +${quarterPayout.slabBonus}
                  </span>
                </div>
              )}
              {quarterPayout.dynastyBonus > 0 && (
                <div className="flex justify-between text-slate-300">
                  <span>Dynasty D{dynastyRank} Bonus</span>
                  <span className="font-hud font-bold text-amber-300">
                    +${quarterPayout.dynastyBonus}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-white/10 flex justify-between font-display text-base text-white">
                <span>Total Earned</span>
                <span className="text-emerald-400">+${quarterPayout.total}</span>
              </div>
            </div>

            {quarterPayout.flaggUpgraded && (
              <div className="mt-3 rounded-lg bg-cyan-950/70 border border-cyan-400/40 px-3 py-1.5 text-xs font-hud text-cyan-200">
                ⭐ Cooper Flagg (Franchise Phenom) gained +15 permanent PTS!
              </div>
            )}

            <button
              type="button"
              onClick={enterHobbyShop}
              className="btn-bevel-gold mt-5 w-full py-3.5 rounded-xl font-display text-base cursor-pointer transition-all"
            >
              VISIT HOBBY SHOP &amp; RIP PACKS →
            </button>
          </div>
        </div>
      )}

      {/* === CHAMPIONSHIP VICTORY OVERLAY === */}
      {phase === 'victory' && (
        <div
          ref={victoryDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'playoffs' ? 'Championship Victory' : 'Showcase Victory'}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto outline-none"
        >
          <div className="vault-glass my-auto w-full max-w-lg rounded-2xl border-2 border-amber-300 p-5 sm:p-7 text-center shadow-[0_0_80px_rgba(251,191,36,0.45)] animate-card-pop">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-amber-400/20 border-2 border-amber-300 mb-3">
              <Trophy className="w-9 h-9 text-amber-300" />
            </div>
            <div className="text-xs font-hud font-bold uppercase tracking-[0.28em] text-cyan-300">
              {mode === 'playoffs' ? 'CHROME COURT NBA CHAMPIONS' : 'EXHIBITION SHOWCASE CHAMPIONS'}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-400 bg-clip-text text-transparent mt-1">
              {mode === 'playoffs' ? 'YOU WON THE NBA FINALS!' : 'SHOWCASE VICTORY!'}
            </h2>
            <p className="text-slate-300 text-sm mt-2">
              You defeated the <strong className="text-white">{currentRival.name}</strong>
              {mode === 'playoffs' && dynastyRank > 1 ? ` on Dynasty ${dynastyRank}` : ''} and
              hoisted the Topps Chrome Championship Trophy!
            </p>

            {quarterPayout?.unlockedDynastyRank && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3.5 py-1 text-xs font-hud font-bold uppercase tracking-wider text-amber-200">
                🔥 DYNASTY {quarterPayout.unlockedDynastyRank} UNLOCKED!
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 rounded-xl border border-amber-200/15 bg-black/55 p-3 sm:p-4">
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Best Play</div>
                <div
                  className="font-display text-sm sm:text-xl text-cyan-300 truncate tabular-nums"
                  title={bestPlayThisRun.toLocaleString()}
                >
                  {bestPlayThisRun >= 10_000_000
                    ? formatCompactScore(bestPlayThisRun)
                    : bestPlayThisRun.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Final Q4</div>
                <div
                  className="font-display text-sm sm:text-xl text-amber-300 truncate tabular-nums"
                  title={quarterScore.toLocaleString()}
                >
                  {quarterScore >= 10_000_000
                    ? formatCompactScore(quarterScore)
                    : quarterScore.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Deck Size</div>
                <div className="font-display text-sm sm:text-xl text-emerald-300">{deck.length}</div>
              </div>
            </div>

            {mode === 'playoffs' && (
              <button
                type="button"
                onClick={handleEnterEndless}
                className="btn-bevel-cyan btn-ready-sheen mt-5 w-full flex flex-col items-center justify-center rounded-xl px-5 py-3 cursor-pointer transition-all"
              >
                <span className="inline-flex items-center gap-2 font-display text-sm sm:text-base tracking-wide">
                  <span>ENTER ENDLESS OVERTIME (OT 1)</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </span>
                <span className="text-[10.5px] font-hud font-bold text-cyan-100/90 mt-0.5">
                  {quarterPayout ? `+$${quarterPayout.total} Finals Payout • ` : ''}
                  Keep your deck, Prestige 1/1 cards &amp; chase escalating targets!
                </span>
              </button>
            )}

            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  handleStartGame(
                    mode,
                    mode === 'playoffs'
                      ? Math.min(
                          hof.highestDynastyUnlocked,
                          quarterPayout?.unlockedDynastyRank ?? dynastyRank
                        )
                      : 1
                  )
                }
                className="btn-bevel-gold flex items-center gap-2 px-6 py-3 rounded-xl font-display cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                {mode === 'playoffs' && quarterPayout?.unlockedDynastyRank
                  ? `PLAY DYNASTY ${quarterPayout.unlockedDynastyRank}!`
                  : 'RUN IT BACK!'}
              </button>
              <button
                type="button"
                onClick={returnToTitle}
                className="vault-pill px-6 py-3 rounded-xl hover:brightness-125 font-hud font-bold uppercase text-slate-200 cursor-pointer transition-all"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === GAME OVER / ENDLESS OVERTIME COMPLETE OVERLAY === */}
      {phase === 'gameover' && (
        <div
          ref={gameOverDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={overtimeRound > 0 ? 'Overtime Run Complete' : 'Game Over'}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto outline-none"
        >
          <div
            className={`vault-glass my-auto w-full max-w-md rounded-2xl border p-6 text-center shadow-2xl animate-card-pop ${
              overtimeRound > 0 ? 'border-amber-300/60' : 'border-rose-500/50'
            }`}
          >
            <div className="text-4xl mb-2">{overtimeRound > 0 ? '🏆🔥' : '🚨🏀'}</div>
            <div
              className={`text-xs font-hud font-bold uppercase tracking-[0.22em] ${
                overtimeRound > 0 ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              FINAL BUZZER • {overtimeRound > 0 ? `OT ${overtimeRound} • ` : ''}
              {currentRival.name} Q{quarter}
            </div>
            <h2
              className={`font-display text-3xl mt-1 ${
                overtimeRound > 0
                  ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-400 bg-clip-text text-transparent'
                  : 'text-white'
              }`}
            >
              {overtimeRound > 0 ? 'OVERTIME RUN COMPLETE!' : 'TOUGH LOSS!'}
            </h2>
            <p className="text-sm text-slate-300 mt-2">
              You scored{' '}
              <strong
                className="text-amber-300 tabular-nums"
                title={quarterScore.toLocaleString()}
              >
                {quarterScore >= 10_000_000
                  ? formatCompactScore(quarterScore)
                  : quarterScore.toLocaleString()}
              </strong>{' '}
              /{' '}
              <strong
                className="text-white tabular-nums"
                title={`${currentTarget.toLocaleString()} PTS`}
              >
                {currentTarget >= 10_000_000
                  ? formatCompactScore(currentTarget)
                  : currentTarget.toLocaleString()}{' '}
                PTS
              </strong>
              .{' '}
              {overtimeRound > 0
                ? 'Championship locked in — legendary Endless Overtime push!'
                : 'Grab more Refractors, Playbook Drills & Graded Slabs on the next run!'}
            </p>

            <div className="mt-4 rounded-xl bg-black/55 border border-white/10 p-3 flex justify-around text-center gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Best Play</div>
                <div
                  className="font-display text-lg text-cyan-300 truncate tabular-nums"
                  title={bestPlayThisRun.toLocaleString()}
                >
                  {bestPlayThisRun >= 10_000_000
                    ? formatCompactScore(bestPlayThisRun)
                    : bestPlayThisRun.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Reached</div>
                <div className="font-display text-lg text-amber-300 tabular-nums">
                  {overtimeRound > 0 ? `OT ${overtimeRound}` : `R${roundIdx + 1}`} • Q{quarter}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStartGame(mode, dynastyRank)}
                className="btn-bevel-gold flex items-center gap-2 px-6 py-3 rounded-xl font-display cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={returnToTitle}
                className="vault-pill px-5 py-3 rounded-xl hover:brightness-125 font-hud font-bold uppercase text-slate-200 cursor-pointer transition-all"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === DECK & PLAYBOOK MODAL & 300-CARD COLLECTION BINDER (Retryable ErrorBoundary + Lazy Chunks) === */}
      {modalTab && (
        <LazyBoundary
          kind="modal"
          label="Deck and Playbook"
          onDismiss={handleCloseModalTab}
          onRetry={handleRetryDeck}
          resetKey={`deck_${modalTab}_${deckRetryEpoch}`}
        >
          <DeckAndPlaybookModal
            initialTab={modalTab}
            deck={deck}
            hand={sortedHand}
            selectedCards={selectedCards}
            selectedComboId={previewCombo?.id ?? null}
            lastComboId={lastComboId}
            drawPileUids={drawPileUids}
            comboLevels={comboLevels}
            comboPlayCounts={comboPlayCounts}
            okcRepeatPenaltyActive={okcRepeatPenaltyActive}
            onClose={handleCloseModalTab}
          />
        </LazyBoundary>
      )}

      {showBinder && (
        <LazyBoundary
          kind="modal"
          label="Set Binder"
          onDismiss={handleCloseBinder}
          onRetry={handleRetryBinder}
          resetKey={`court_binder_${binderRetryEpoch}`}
        >
          <CollectionBinderModal
            binder={binder}
            franchiseStarId={hof.franchiseStarId ?? null}
            onSetFranchiseStar={handleSetFranchiseStar}
            onClose={handleCloseBinder}
          />
        </LazyBoundary>
      )}
    </div>
  );
}
