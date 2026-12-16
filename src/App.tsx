import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  BookOpen,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  ArrowUpDown,
  Home,
} from 'lucide-react';
import { ArenaHaloJumbotron } from './components/ArenaHaloJumbotron';
import { ChromeCard } from './components/ChromeCard';
import { CollectionBinderModal } from './components/CollectionBinderModal';
import { CourtBackdrop } from './components/CourtBackdrop';
import { CustomRookieModal } from './components/CustomRookieModal';
import { DeckAndPlaybookModal } from './components/DeckAndPlaybookModal';
import {
  DRILL_COST,
  FOIL_LAB_PTS_BONUS,
  HobbyShop,
  MAX_SLABS,
  MIN_DECK_SIZE,
  REROLL_COST,
} from './components/HobbyShop';
import { PackRipperModal } from './components/PackRipperModal';
import { PsaSlab } from './components/PsaSlab';
import { TitleScreen } from './components/TitleScreen';
import { PACK_CONFIGS } from './data/packs';
import { MODERN_PLAYERS } from './data/players';
import { getNextRefractorTier, REFRACTORS, rollSerialNumber } from './data/refractors';
import { PLAYOFF_RIVALS, QUICK_GAME_RIVAL } from './data/rivals';
import { PSA_SLABS } from './data/slabs';
import {
  ALL_PLAY_COMBOS,
  COMBO_BY_ID,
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
  RivalTeam,
  ScoreStep,
  ScreenPhase,
  SlabTemplate,
} from './types/game';
import { sfx } from './utils/sound';
import {
  addSavedRookie,
  loadCollectionBinder,
  loadHallOfFame,
  recordCardsInBinder,
  removeSavedRookie,
  saveCollectionBinder,
  saveHallOfFame,
} from './utils/storage';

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

export default function App() {
  const [phase, setPhase] = useState<ScreenPhase>('title');
  const [mode, setMode] = useState<GameMode>('playoffs');
  const [soundOn, setSoundOn] = useState(true);
  const [hof, setHof] = useState<HallOfFame>(() => loadHallOfFame());
  const [binder, setBinder] = useState<CollectionBinder>(() => loadCollectionBinder());
  const [showBinder, setShowBinder] = useState(false);
  const [showRookieMaker, setShowRookieMaker] = useState(false);
  const [modalTab, setModalTab] = useState<'deck' | 'playbook' | null>(null);

  // Core Run State
  const [deck, setDeck] = useState<CardInstance[]>([]);
  const [slabs, setSlabs] = useState<SlabTemplate[]>([]);
  const [comboLevels, setComboLevels] = useState<ComboLevels>({});
  const [usedComboIds, setUsedComboIds] = useState<string[]>([]);
  const [packsRippedRun, setPacksRippedRun] = useState(0);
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
  const [bestPlayThisRun, setBestPlayThisRun] = useState(0);

  // Consolidated Scoring Playback State
  const [scoring, setScoring] = useState<ScoringPlayback | null>(null);
  const [lastPlaySlam, setLastPlaySlam] = useState<number | null>(null);
  const scoringTimersRef = useRef<number[]>([]);
  const isScoringRef = useRef(false);

  // Quarter Clear Summary
  const [quarterPayout, setQuarterPayout] = useState<{
    baseBonus: number;
    leftoverBonus: number;
    interestBonus: number;
    slabBonus: number;
    total: number;
    flaggUpgraded: boolean;
  } | null>(null);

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
  const [failedRivalLogo, setFailedRivalLogo] = useState<string | null>(null);

  const isScoring = scoring !== null;
  const rivalsList: RivalTeam[] = mode === 'quick' ? [QUICK_GAME_RIVAL] : PLAYOFF_RIVALS;
  const currentRival = rivalsList[Math.min(roundIdx, rivalsList.length - 1)];
  const currentTarget = currentRival.quarterTargets[quarter - 1];
  const activeBossModifier = quarter === 4 ? currentRival.bossModifier : null;

  useEffect(() => {
    saveHallOfFame(hof);
  }, [hof]);

  useEffect(() => {
    saveCollectionBinder(binder);
  }, [binder]);

  const clearScoringTimers = () => {
    scoringTimersRef.current.forEach((id) => window.clearTimeout(id));
    scoringTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScoringTimers();
    };
  }, []);

  const returnToTitle = () => {
    clearScoringTimers();
    isScoringRef.current = false;
    setScoring(null);
    setModalTab(null);
    setShowBinder(false);
    setShowRookieMaker(false);
    setQuarterPayout(null);
    setOpeningPack(null);
    setPhase('title');
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    sfx.enabled = next;
    if (next) sfx.playCardSelect(true);
  };

  const startQuarter = (
    activeDeck: CardInstance[],
    activeSlabs: SlabTemplate[],
    targetRoundIdx: number,
    targetQuarter: number,
    activeMode: GameMode = mode
  ) => {
    clearScoringTimers();
    isScoringRef.current = false;

    const shuffled = shuffleArray(activeDeck);
    const initialHand = shuffled.slice(0, HAND_SIZE);
    const remainingDraw = shuffled.slice(HAND_SIZE);

    const activeRivals = activeMode === 'quick' ? [QUICK_GAME_RIVAL] : PLAYOFF_RIVALS;
    const rival = activeRivals[Math.min(targetRoundIdx, activeRivals.length - 1)];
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
    setSelectedUids([]);
    setQuarterScore(0);
    setPossessionsLeft(BASE_POSSESSIONS + extraPoss);
    setPossessionsUsed(0);
    setSubsLeft(startingSubs);
    setSubsUsed(0);
    setLastComboId(null);
    setScoring(null);
    setLastPlaySlam(null);
    setModalTab(null);
    setShowBinder(false);
    setShowRookieMaker(false);
    setOpeningPack(null);
    setQuarterPayout(null);
    setPhase('game');
  };

  const handleStartGame = (selectedMode: GameMode) => {
    sfx.playBuzzerWin();
    const starter = generateStarterDeck(hof.savedRookies);
    setBinder((prev) => recordCardsInBinder(prev, starter));
    setMode(selectedMode);
    setDeck(starter);
    setSlabs([]);
    setComboLevels({});
    setUsedComboIds([]);
    setPacksRippedRun(0);
    setCash(8);
    setBestPlayThisRun(0);
    setHof((prev) => ({ ...prev, gamesPlayed: prev.gamesPlayed + 1 }));
    startQuarter(starter, [], 0, 1, selectedMode);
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
  ]);

  const previewCombo = synergyPreview.combo;

  const toggleSelectCard = (uid: string) => {
    if (phase !== 'game' || isScoringRef.current) return;
    const alreadySelected = selectedUids.includes(uid);
    if (!alreadySelected && selectedUids.length >= 5) return;
    sfx.playCardSelect(!alreadySelected);
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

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
    const newQuarterScore = quarterScore + result.totalScore;
    const cashAfterPlay = startingCashBeforePlay + result.cashEarned;
    setQuarterScore(newQuarterScore);
    setLastPlaySlam(result.totalScore);
    setLastComboId(result.combo.id);
    setUsedComboIds((prev) =>
      prev.includes(result.combo.id) ? prev : [...prev, result.combo.id]
    );
    if (result.cashEarned > 0) {
      setCash(cashAfterPlay);
    }

    setBestPlayThisRun((b) => Math.max(b, result.totalScore));
    setHof((prev) => ({
      ...prev,
      highScoreSinglePlay: Math.max(prev.highScoreSinglePlay, result.totalScore),
      highScoreQuarter: Math.max(prev.highScoreQuarter, newQuarterScore),
    }));

    sfx.playSwishAndSlam(result.totalScore >= 2500);

    // Check Quarter Victory!
    if (newQuarterScore >= currentTarget) {
      const timerId = window.setTimeout(() => {
        isScoringRef.current = false;
        setScoring(null);
        setModalTab(null);
        setShowBinder(false);

        // Cooper Flagg permanent scaling!
        let flaggUpgraded = false;
        const upgradedDeck = deck.map((c) => {
          if (c.templateId === 'flagg') {
            flaggUpgraded = true;
            return { ...c, bonusPermanentPts: c.bonusPermanentPts + 15 };
          }
          return c;
        });
        if (flaggUpgraded) setDeck(upgradedDeck);

        const isFinalQuarterOfRun =
          quarter === 4 && roundIdx === rivalsList.length - 1;

        if (isFinalQuarterOfRun) {
          sfx.playBuzzerWin();
          setHof((prev) => ({
            ...prev,
            championshipsWon: prev.championshipsWon + 1,
          }));
          confetti({
            particleCount: 160,
            spread: 110,
            origin: { y: 0.45 },
            colors: ['#fef08a', '#fbbf24', '#38bdf8', '#e879f9'],
          });
          setPhase('victory');
          return;
        }

        const baseBonus = 7 + roundIdx * 2 + (quarter === 4 ? 4 : 0);
        const leftoverBonus = nextPossLeft * 2;
        const interestBonus = Math.min(5, Math.floor(cashAfterPlay / 5));
        const slabBonus = slabs.some((s) => s.id === 'slab_gold_case') ? 5 : 0;
        const total = baseBonus + leftoverBonus + interestBonus + slabBonus;

        setCash((c) => c + total);
        setQuarterPayout({
          baseBonus,
          leftoverBonus,
          interestBonus,
          slabBonus,
          total,
          flaggUpgraded,
        });
        sfx.playBuzzerWin();
        confetti({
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
        played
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
    });

    setHand(keptHand);
    setSelectedUids([]);
    setPossessionsLeft(nextPossLeft);
    setPossessionsUsed((p) => p + 1);
    setScoring({ played, result, stepIdx: 0 });
    setLastPlaySlam(null);

    clearScoringTimers();
    const stepDelay = result.steps.length > 12 ? 190 : 250;
    result.steps.forEach((step, idx) => {
      const id = window.setTimeout(() => {
        setScoring((prev) => (prev ? { ...prev, stepIdx: idx } : null));
        sfx.playScoreTick(idx, step.accent);
      }, idx * stepDelay);
      scoringTimersRef.current.push(id);
    });

    const finishId = window.setTimeout(() => {
      finalizePossession(played, result, keptHand, nextPossLeft, cashSnapshot);
    }, result.steps.length * stepDelay + 220);
    scoringTimersRef.current.push(finishId);
  };

  const nextQuarterInfo = useMemo(() => {
    if (quarter < 4) {
      return { nextRoundIdx: roundIdx, nextQuarter: quarter + 1 };
    }
    return {
      nextRoundIdx: Math.min(roundIdx + 1, rivalsList.length - 1),
      nextQuarter: 1,
    };
  }, [quarter, roundIdx, rivalsList.length]);

  const favoredDrillIds = useMemo(
    () => Array.from(new Set([...Object.keys(comboLevels), ...usedComboIds])),
    [comboLevels, usedComboIds]
  );

  const enterHobbyShop = () => {
    if (phase !== 'quarter_clear') return;
    sfx.playCashRegister();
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
    setCash((c) => c - config.price);
    setPacksRippedRun((n) => n + 1);
    const ownedIds = new Set(Object.keys(binder));
    const rolled = generatePackCards(packType, ownedIds);
    const newCardIds = new Set(
      rolled.filter((c) => !c.template.isCustom && !ownedIds.has(c.templateId)).map((c) => c.templateId)
    );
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

    setOpeningPack({ id: `${Date.now()}_${rolled[0]?.uid ?? packType}`, type: packType, cards: rolled, newCardIds });
    setPhase('pack_open');
  };

  const handleConfirmDraft = (selectedDraft: CardInstance[]) => {
    if (phase !== 'pack_open' || !openingPack) return;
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

  const handleRerollSlabs = () => {
    if (phase !== 'shop') return;
    if (cash < REROLL_COST) return;
    sfx.playSubShuffle();
    setCash((c) => c - REROLL_COST);
    setShopSlabs(rollShopSlabs(slabs, 3));
    setShopDrills(rollShopDrills(3, favoredDrillIds));
  };

  const handleUpgradeCard = (cardUid: string, cost: number) => {
    if (phase !== 'shop') return;
    if (cash < cost) return;
    const target = deck.find((c) => c.uid === cardUid);
    if (!target) return;
    const nextTier = getNextRefractorTier(target.refractor);
    if (!nextTier) return;

    const newSerial = rollSerialNumber(nextTier);
    const upgradedCard: CardInstance = {
      ...target,
      refractor: nextTier,
      serialNumber: newSerial,
      bonusPermanentPts: target.bonusPermanentPts + FOIL_LAB_PTS_BONUS,
    };
    setCash((c) => c - cost);
    setDeck((prev) => prev.map((card) => (card.uid === cardUid ? upgradedCard : card)));
    setBinder((prev) => recordCardsInBinder(prev, [upgradedCard]));

    sfx.playCardReveal(REFRACTORS[nextTier].tierIndex);
    if (nextTier === 'superfractor') {
      confetti({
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
    const { next } = addSavedRookie(hof, rc);
    setHof(next);
  };

  const handleRemoveCustomRookie = (idx: number) => {
    sfx.playCardSelect(false);
    const next = removeSavedRookie(hof, idx);
    setHof(next);
  };

  const currentStep: ScoreStep | null = scoring
    ? scoring.result.steps[Math.min(scoring.stepIdx, scoring.result.steps.length - 1)] ?? null
    : null;

  const progressPct = Math.min(100, Math.round((quarterScore / currentTarget) * 100));

  // === RENDER SCREENS ===
  if (phase === 'title') {
    const isTitleOverlayOpen = showRookieMaker || showBinder;
    return (
      <>
        <div inert={isTitleOverlayOpen || undefined} aria-hidden={isTitleOverlayOpen || undefined}>
          <TitleScreen
            hof={hof}
            collectedCount={collectedCount}
            soundOn={soundOn}
            onToggleSound={toggleSound}
            onStartGame={handleStartGame}
            onOpenRookieMaker={() => setShowRookieMaker(true)}
            onOpenBinder={() => setShowBinder(true)}
          />
        </div>
        {showRookieMaker && (
          <CustomRookieModal
            savedRookies={hof.savedRookies}
            onSaveRookie={handleSaveCustomRookie}
            onRemoveRookie={handleRemoveCustomRookie}
            onClose={() => setShowRookieMaker(false)}
          />
        )}
        {showBinder && (
          <CollectionBinderModal binder={binder} onClose={() => setShowBinder(false)} />
        )}
      </>
    );
  }

  if (phase === 'shop' || phase === 'pack_open') {
    const nextRival = rivalsList[nextQuarterInfo.nextRoundIdx];
    const isPackOverlayOpen = phase === 'pack_open' && openingPack !== null;
    return (
      <>
        <div inert={isPackOverlayOpen || undefined} aria-hidden={isPackOverlayOpen || undefined}>
          <HobbyShop
            cash={cash}
            deck={deck}
            slabs={slabs}
            shopSlabs={shopSlabs}
            shopDrills={shopDrills}
            comboLevels={comboLevels}
            nextRival={nextRival}
            nextQuarter={nextQuarterInfo.nextQuarter}
            onBuyPack={handleBuyPack}
            onBuySlab={handleBuySlab}
            onBuyDrill={handleBuyDrill}
            onSellSlab={handleSellSlab}
            onRerollSlabs={handleRerollSlabs}
            onUpgradeCard={handleUpgradeCard}
            onCutCard={handleCutCard}
            onContinue={() => {
              if (phase !== 'shop') return;
              startQuarter(
                deck,
                slabs,
                nextQuarterInfo.nextRoundIdx,
                nextQuarterInfo.nextQuarter
              );
            }}
          />
        </div>
        {isPackOverlayOpen && openingPack && (
          <PackRipperModal
            key={openingPack.id}
            packType={openingPack.type}
            cards={openingPack.cards}
            newCardIds={openingPack.newCardIds}
            onConfirmDraft={handleConfirmDraft}
          />
        )}
      </>
    );
  }

  const isCourtBlocked = phase !== 'game' || modalTab !== null || showBinder;

  return (
    <div className="min-h-[100dvh] arena-bg flex flex-col px-2 sm:px-4 py-2 select-none">
      <div
        inert={isCourtBlocked || undefined}
        aria-hidden={isCourtBlocked || undefined}
        className="mx-auto w-full max-w-[1400px] flex-1 flex flex-col gap-2.5"
      >
        {/* === TOP ARENA BAR: SMOKED-GLASS MATCHUP + VARIATION B HALO JUMBOTRON + BRASS SLAB PEDESTAL === */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
          {/* Left: Smoked-Glass Matchup Plaque + Cash & Vault Utility */}
          <div className="lg:col-span-4 vault-glass rounded-2xl p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[9.5px] font-hud font-bold uppercase tracking-[0.2em] text-amber-300/90 truncate">
                    {currentRival.roundTitle}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {currentRival.logoUrl && failedRivalLogo !== currentRival.logoUrl ? (
                      <img
                        src={currentRival.logoUrl}
                        alt={currentRival.name}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedRivalLogo(currentRival.logoUrl)}
                        className="w-6 h-6 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                      />
                    ) : (
                      <span className="text-base leading-none shrink-0">
                        {currentRival.mascotEmoji}
                      </span>
                    )}
                    <h2 className="font-display text-sm sm:text-base text-white truncate">
                      vs. {currentRival.name}
                    </h2>
                  </div>
                </div>

                <div className="shrink-0 px-2.5 py-1 rounded-lg bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 text-slate-950 font-display text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_3px_10px_rgba(0,0,0,0.6)]">
                  Q{quarter} / 4
                </div>
              </div>

              {/* Slim Inlaid Brass Matchup Progress Bar */}
              <div className="mt-2 h-1.5 w-full rounded-full bg-black/75 border border-amber-200/20 overflow-hidden shadow-inner">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-600 via-amber-300 to-yellow-100 transition-all duration-500 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {activeBossModifier && (
                <div className="mt-1.5 rounded-lg bg-rose-950/80 border border-rose-400/45 px-2 py-1 text-[10px] text-rose-200 leading-snug shadow-inner">
                  <strong className="text-rose-300 font-hud uppercase">
                    🚨 Q4 BOSS ({activeBossModifier.name}):
                  </strong>{' '}
                  {activeBossModifier.description}
                </div>
              )}
            </div>

            {/* Cash, Draw Pile & Compact Smoked-Glass Utility Strip */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/45 px-2.5 py-1 flex items-center justify-between shadow-inner">
                  <span className="text-[9px] font-hud font-bold uppercase tracking-wider text-emerald-300/90">
                    Cash
                  </span>
                  <span className="font-display text-base text-emerald-300">${cash}</span>
                </div>
                <div className="rounded-xl border border-cyan-400/25 bg-black/45 px-2.5 py-1 flex items-center justify-between shadow-inner">
                  <span className="text-[9px] font-hud font-bold uppercase tracking-wider text-cyan-300/90">
                    Draw
                  </span>
                  <span className="font-display text-base text-white">
                    {drawPile.length}
                    <span className="text-[11px] text-slate-400">/{deck.length}</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  disabled={isScoring}
                  onClick={() => setModalTab('deck')}
                  className="vault-pill flex flex-col items-center justify-center py-1 rounded-lg hover:brightness-125 disabled:opacity-45 text-[8.5px] font-hud font-bold text-cyan-200 cursor-pointer disabled:cursor-not-allowed transition-all"
                  title="Inspect My Deck"
                >
                  <Layers className="w-3.5 h-3.5 mb-0.5" />
                  DECK
                </button>
                <button
                  type="button"
                  disabled={isScoring}
                  onClick={() => setModalTab('playbook')}
                  className="vault-pill flex flex-col items-center justify-center py-1 rounded-lg hover:brightness-125 disabled:opacity-45 text-[8.5px] font-hud font-bold text-amber-200 cursor-pointer disabled:cursor-not-allowed transition-all"
                  title="View Combos & Refractors"
                >
                  <BookOpen className="w-3.5 h-3.5 mb-0.5" />
                  COMBOS
                </button>
                <button
                  type="button"
                  disabled={isScoring}
                  onClick={() => setShowBinder(true)}
                  className="vault-pill flex flex-col items-center justify-center py-1 rounded-lg hover:brightness-125 disabled:opacity-45 text-[8.5px] font-hud font-bold text-emerald-200 cursor-pointer disabled:cursor-not-allowed transition-all"
                  title={`2025-26 Topps Chrome Set Binder (${collectedCount}/300)`}
                >
                  <Sparkles className="w-3.5 h-3.5 mb-0.5" />
                  SET
                </button>
                <button
                  type="button"
                  onClick={toggleSound}
                  className="vault-pill flex flex-col items-center justify-center py-1 rounded-lg hover:brightness-125 text-[8.5px] font-hud font-bold text-slate-200 cursor-pointer transition-all"
                  title="Toggle Sound"
                >
                  {soundOn ? (
                    <Volume2 className="w-3.5 h-3.5 mb-0.5 text-cyan-300" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 mb-0.5 text-slate-500" />
                  )}
                  SFX
                </button>
                <button
                  type="button"
                  onClick={returnToTitle}
                  className="vault-pill flex flex-col items-center justify-center py-1 rounded-lg hover:border-rose-400/50 hover:text-rose-200 text-[8.5px] font-hud font-bold text-slate-300 cursor-pointer transition-all"
                  title="Return to Title Screen"
                >
                  <Home className="w-3.5 h-3.5 mb-0.5" />
                  MENU
                </button>
              </div>
            </div>
          </div>

          {/* Center: Variation B — Sculpted Carbon-Fiber Arena Halo Points Jumbotron */}
          <div className="lg:col-span-4 flex items-center justify-center">
            <ArenaHaloJumbotron
              score={quarterScore}
              target={currentTarget}
              quarter={quarter}
              isScoring={isScoring}
              lastPlaySlam={lastPlaySlam}
            />
          </div>

          {/* Right: Illuminated Brushed-Brass & Acrylic Graded Slab Pedestal */}
          <div className="lg:col-span-4 brass-pedestal relative rounded-2xl px-3 pt-2.5 pb-2 flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between mb-1 px-1">
              <span className="text-[10px] font-hud font-bold uppercase tracking-[0.18em] text-amber-200">
                GRADED SLAB PEDESTAL ({slabs.length}/{MAX_SLABS})
              </span>
              <span className="text-[9.5px] font-hud text-amber-200/65 uppercase tracking-wider">
                PSA 10 / BGS 10
              </span>
            </div>

            {slabs.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-3 px-2 rounded-xl border border-dashed border-amber-300/25 bg-black/30 text-[11px] text-amber-100/70 font-hud text-center">
                <Sparkles className="w-4 h-4 text-amber-300/80 shrink-0" />
                <span>Buy Graded Slabs in the Hobby Shop between quarters!</span>
              </div>
            ) : (
              <div className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar py-5 px-4">
                {slabs.map((slab) => (
                  <div key={slab.id} className="shrink-0">
                    <PsaSlab
                      slab={slab}
                      compact
                      pulsing={
                        (currentStep?.sourceType === 'slab' &&
                          currentStep.sourceUid === slab.id) ||
                        (!isScoring && synergyPreview.activeSlabIds.has(slab.id))
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Illuminated Brushed-Brass Pedestal Base Rail */}
            <div className="mt-1.5 h-[4px] w-full rounded-full brass-pedestal-base opacity-90" aria-hidden="true" />
          </div>
        </div>

        {/* === CENTER DARK LACQUERED HERRINGBONE HARDWOOD COURT === */}
        <div className="relative rounded-2xl border border-amber-300/30 hardwood-surface px-2.5 sm:px-4 py-3.5 sm:py-4 shadow-[inset_0_0_75px_rgba(0,0,0,0.78),0_18px_40px_rgba(0,0,0,0.7)] min-h-[184px] flex flex-col items-center justify-center overflow-hidden">
          <CourtBackdrop />

          {/* Floating Frosted Smoked-Glass Center-Court Combo & Scoring Banner */}
          <div className="relative z-10 w-full max-w-2xl vault-glass rounded-2xl px-3 sm:px-5 py-2.5 sm:py-3 text-center overflow-hidden">
            {/* Hairline Brushed-Brass Specular Accent Glow */}
            <div
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[1.5px] w-2/3"
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(251,191,36,0.8), rgba(255,255,255,0.7), rgba(56,189,248,0.8), transparent)',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 h-[1.5px] w-1/2"
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(251,191,36,0.55), transparent)',
              }}
              aria-hidden="true"
            />

            {scoring && currentStep ? (
              <div key={currentStep.id} className="animate-score-pulse">
                <div className="text-[11px] font-hud font-bold uppercase tracking-[0.22em] text-amber-300">
                  {scoring.result.combo.name}
                  {(scoring.result.combo.level ?? 1) > 1
                    ? ` (LV.${scoring.result.combo.level})`
                    : ''}
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:gap-4">
                  <div className="rounded-xl bg-cyan-950/75 border border-cyan-400/50 px-2 sm:px-3.5 py-1 shadow-inner">
                    <div className="text-[9px] font-hud uppercase text-cyan-300">PTS</div>
                    <div className="font-display text-lg sm:text-3xl text-cyan-200">
                      {currentStep.runningPts}
                    </div>
                  </div>
                  <div className="font-display text-base sm:text-2xl text-amber-200/70">×</div>
                  <div className="rounded-xl bg-amber-950/75 border border-amber-400/50 px-2 sm:px-3.5 py-1 shadow-inner">
                    <div className="text-[9px] font-hud uppercase text-amber-300">MULT</div>
                    <div className="font-display text-lg sm:text-3xl text-amber-300">
                      {currentStep.runningMult.toFixed(2)}x
                    </div>
                  </div>
                  <div className="font-display text-base sm:text-2xl text-amber-200/70">=</div>
                  <div className="rounded-xl bg-emerald-950/75 border border-emerald-400/50 px-2 sm:px-3.5 py-1 shadow-inner">
                    <div className="text-[9px] font-hud uppercase text-emerald-300">PLAY SCORE</div>
                    <div className="font-display text-lg sm:text-3xl text-emerald-300">
                      {Math.round(currentStep.runningPts * currentStep.runningMult).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Live Play-by-Play Ticker */}
                <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-amber-200/20 bg-black/65 px-3 py-0.5 text-xs">
                  <span className="font-display text-amber-300">{currentStep.label}</span>
                  <span className="text-slate-300">{currentStep.detail}</span>
                  {currentStep.deltaPts !== undefined && (
                    <span
                      className={`font-hud font-bold ${
                        currentStep.deltaPts < 0 ? 'text-rose-400' : 'text-cyan-300'
                      }`}
                    >
                      {currentStep.deltaPts >= 0 ? `+${currentStep.deltaPts}` : currentStep.deltaPts} PTS
                    </span>
                  )}
                  {currentStep.deltaMult !== undefined && (
                    <span
                      className={`font-hud font-bold ${
                        currentStep.deltaMult < 0 ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {currentStep.deltaMult >= 0 ? `+${currentStep.deltaMult}x` : `${currentStep.deltaMult}x`}
                    </span>
                  )}
                  {currentStep.multFactor !== undefined && (
                    <span
                      className={`font-hud font-bold ${
                        currentStep.multFactor < 1 ? 'text-rose-400' : 'text-fuchsia-300'
                      }`}
                    >
                      ×{currentStep.multFactor} MULT!
                    </span>
                  )}
                  {currentStep.deltaCash !== undefined && (
                    <span className="font-hud font-bold text-emerald-300">
                      +${currentStep.deltaCash}
                    </span>
                  )}
                </div>
              </div>
            ) : previewCombo ? (
              <div>
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <span className="font-display text-lg sm:text-2xl tracking-wide bg-gradient-to-b from-[#fff3c4] via-amber-300 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(251,191,36,0.35)]">
                    {previewCombo.name}
                  </span>
                  <span className="inline-flex items-baseline gap-1.5 font-display text-lg sm:text-2xl">
                    <span className="text-white">{previewCombo.basePts}</span>
                    <span className="text-slate-400 text-base sm:text-lg">×</span>
                    <span className="text-cyan-300 drop-shadow-[0_0_10px_rgba(56,189,248,0.5)]">
                      {previewCombo.baseMult.toFixed(2)}x
                    </span>
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  {(previewCombo.level ?? 1) > 1 && (
                    <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 border border-fuchsia-400/60 text-[10px] font-hud font-bold text-fuchsia-200">
                      LV.{previewCombo.level}
                    </span>
                  )}
                  {synergyPreview.willBeOnFire && (
                    <span className="px-2 py-0.5 rounded-full bg-orange-500/25 border border-orange-400/70 text-[10px] font-hud font-bold text-orange-200">
                      🔥 ON FIRE ×1.25!
                    </span>
                  )}
                  {synergyPreview.bossCountered && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/70 text-[10px] font-hud font-bold text-emerald-200">
                      🛡️ BOSS COUNTERED!
                    </span>
                  )}
                  <span className="text-[11px] font-hud font-bold text-emerald-300">
                    ★ {synergyPreview.activeAbilityUids.size} Abilit
                    {synergyPreview.activeAbilityUids.size === 1 ? 'y' : 'ies'} +{' '}
                    {synergyPreview.activeSlabIds.size} Slab
                    {synergyPreview.activeSlabIds.size === 1 ? '' : 's'} Active
                  </span>
                </div>

                {synergyPreview.bossWarning && (
                  <div className="mt-1.5 inline-block px-2.5 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/70 text-[10.5px] font-hud font-bold text-rose-200">
                    ⚠️ {synergyPreview.bossWarning}
                  </div>
                )}
                <div className="text-[11px] sm:text-xs text-slate-300/90 mt-1">
                  {previewCombo.tagline}
                </div>
              </div>
            ) : (
              <div className="py-1">
                <div className="font-display text-lg sm:text-2xl tracking-wider bg-gradient-to-b from-[#fff5d6] via-amber-200 to-amber-400 bg-clip-text text-transparent drop-shadow-[0_2px_12px_rgba(251,191,36,0.3)]">
                  CHROME COURT
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  Pick <strong className="text-white">1 to 5 NBA Cards</strong> from the dock below! Mix up different combos between possessions to ignite{' '}
                  <span className="text-orange-300 font-semibold">🔥 ON FIRE (×1.25 MULT)</span>!
                </p>
                {lastPlaySlam !== null && (
                  <div className="mt-1 text-xs font-hud font-bold text-emerald-300">
                    Last Play{lastComboId && COMBO_BY_ID[lastComboId] ? ` (${COMBO_BY_ID[lastComboId].name})` : ''}: +{lastPlaySlam.toLocaleString()} PTS!
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Active Scoring Lineup Cards on the Hardwood */}
          {scoring && scoring.played.length > 0 && (
            <div className="relative z-10 mt-9 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-9">
              {scoring.played.map((card) => (
                <div key={card.uid} className="animate-card-pop">
                  <ChromeCard
                    card={card}
                    compact
                    highlighting={currentStep?.sourceUid === card.uid}
                    badgeText={
                      currentStep?.sourceUid === card.uid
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
              ))}
            </div>
          )}
        </div>

        {/* === CONCEPT 1 COURTSIDE BOTTOM DECK UI: BEVELED BUTTONS + BRUSHED-GUNMETAL CARD DOCK === */}
        <div className="gunmetal-dock relative rounded-2xl px-2.5 sm:px-4 pt-3 pb-2.5 flex flex-col gap-2">
          {/* Centered Tactile Controls Strip */}
          <div className="relative z-30 flex flex-wrap items-center justify-center lg:justify-between gap-2.5">
            {/* Left Smoked-Glass Pill Counters */}
            <div className="flex items-center gap-2">
              <div className="vault-pill flex items-center gap-2 rounded-full px-3.5 py-1.5">
                <span className="text-[9.5px] font-hud font-bold uppercase tracking-wider text-slate-300">
                  Possessions
                </span>
                <span className="font-display text-base sm:text-lg text-amber-300 leading-none">
                  {possessionsLeft}
                </span>
              </div>
              <div className="vault-pill flex items-center gap-2 rounded-full px-3.5 py-1.5">
                <span className="text-[9.5px] font-hud font-bold uppercase tracking-wider text-slate-300">
                  Subs
                </span>
                <span className="font-display text-base sm:text-lg text-cyan-300 leading-none">
                  {subsLeft}
                </span>
              </div>
            </div>

            {/* Center Physical Beveled Brushed-Gold RUN PLAY! & Anodized Cyan SUB OUT */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={isScoring || selectedCards.length === 0 || possessionsLeft <= 0}
                onClick={handleRunPlay}
                className={`flex items-center gap-2 rounded-xl px-6 sm:px-7 py-2.5 font-display text-sm sm:text-base tracking-wide transition-all ${
                  !isScoring && selectedCards.length > 0 && possessionsLeft > 0
                    ? 'btn-bevel-gold cursor-pointer'
                    : 'btn-bevel-disabled cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                RUN PLAY! ({selectedCards.length}/5)
              </button>

              <button
                type="button"
                disabled={isScoring || selectedCards.length === 0 || subsLeft <= 0}
                onClick={handleSubstitute}
                className={`flex items-center gap-1.5 rounded-xl px-5 py-2.5 font-display text-xs sm:text-sm tracking-wide uppercase transition-all ${
                  !isScoring && selectedCards.length > 0 && subsLeft > 0
                    ? 'btn-bevel-cyan cursor-pointer'
                    : 'btn-bevel-disabled cursor-not-allowed'
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                SUB OUT ({selectedCards.length})
              </button>
            </div>

            {/* Right Smoked-Glass Sort & Clear Pills */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSortMode((m) => (m === 'position' ? 'rarity' : 'position'))
                }
                className="vault-pill flex items-center gap-1.5 rounded-full hover:brightness-125 px-3.5 py-2 text-[10.5px] font-hud font-bold uppercase tracking-wider text-slate-200 cursor-pointer transition-all"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-amber-300" />
                Sort: {sortMode === 'position' ? 'POS' : 'CHROME'}
              </button>
              {selectedUids.length > 0 && !isScoring && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.playCardSelect(false);
                    setSelectedUids([]);
                  }}
                  className="vault-pill rounded-full hover:brightness-125 px-3 py-2 text-[10.5px] font-hud font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer transition-all"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Mobile swipe hint */}
          <div className="sm:hidden flex items-center justify-between px-1 text-[10px] font-hud uppercase tracking-wider text-slate-400">
            <span>Tap cards to build lineup ({selectedCards.length}/5)</span>
            <span className="text-amber-300">Swipe dock →</span>
          </div>

          {/* Brushed-Gunmetal Card Dock Cradling the Hand */}
          <div className="relative">
            {/* Recessed Dark Metallic Gunmetal Dock Base Rail */}
            <div
              className="gunmetal-dock-rail pointer-events-none absolute inset-x-0 bottom-0 h-16 rounded-xl"
              aria-hidden="true"
            />
            <div
              className={`relative z-10 pt-11 pb-5 sm:pt-8 sm:pb-2.5 flex flex-nowrap overflow-x-auto no-scrollbar snap-x snap-mandatory sm:flex-wrap sm:overflow-visible ${
                sortedHand.length <= HAND_SIZE ? 'xl:flex-nowrap' : ''
              } items-end justify-start sm:justify-center gap-x-2.5 gap-y-9 min-h-[262px] sm:min-h-[274px] px-1.5 sm:px-2`}
            >
              {sortedHand.map((card) => (
                <div key={card.uid} className="shrink-0 snap-center">
                  <ChromeCard
                    card={card}
                    selected={selectedUids.includes(card.uid)}
                    abilityActive={synergyPreview.activeAbilityUids.has(card.uid)}
                    disabled={isScoring}
                    onClick={() => toggleSelectCard(card.uid)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* === QUARTER CLEAR OVERLAY === */}
      {phase === 'quarter_clear' && quarterPayout && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/85 backdrop-blur-md modal-safe-backdrop overflow-y-auto">
          <div className="vault-glass my-auto w-full max-w-md rounded-2xl border-2 border-amber-300/60 p-6 text-center shadow-[0_0_70px_rgba(251,191,36,0.3)] animate-card-pop">
            <div className="text-4xl mb-2">🏀🔥</div>
            <div className="text-xs font-hud font-bold uppercase tracking-[0.25em] text-cyan-300">
              {currentRival.name} • QUARTER {quarter}
            </div>
            <h2 className="font-display text-3xl bg-gradient-to-r from-amber-200 via-white to-emerald-300 bg-clip-text text-transparent mt-1">
              QUARTER VICTORY!
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              You crushed the target with{' '}
              <strong className="text-amber-300">{quarterScore.toLocaleString()} PTS</strong>!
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
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto">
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
              You defeated the <strong className="text-white">{currentRival.name}</strong> and hoisted the Topps Chrome Championship Trophy!
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 rounded-xl border border-amber-200/15 bg-black/55 p-3 sm:p-4">
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Best Play</div>
                <div className="font-display text-sm sm:text-xl text-cyan-300 truncate">
                  {bestPlayThisRun.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Final Q4</div>
                <div className="font-display text-sm sm:text-xl text-amber-300 truncate">
                  {quarterScore.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-hud uppercase text-slate-400">Deck Size</div>
                <div className="font-display text-sm sm:text-xl text-emerald-300">{deck.length}</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStartGame(mode)}
                className="btn-bevel-gold flex items-center gap-2 px-6 py-3 rounded-xl font-display cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                RUN IT BACK!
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

      {/* === GAME OVER OVERLAY === */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto">
          <div className="vault-glass my-auto w-full max-w-md rounded-2xl border border-rose-500/50 p-6 text-center shadow-2xl animate-card-pop">
            <div className="text-4xl mb-2">🚨🏀</div>
            <div className="text-xs font-hud font-bold uppercase tracking-[0.22em] text-rose-400">
              FINAL BUZZER • {currentRival.name} Q{quarter}
            </div>
            <h2 className="font-display text-3xl text-white mt-1">TOUGH LOSS!</h2>
            <p className="text-sm text-slate-300 mt-2">
              You scored <strong className="text-amber-300">{quarterScore.toLocaleString()}</strong> /{' '}
              <strong className="text-white">{currentTarget.toLocaleString()} PTS</strong>.
              Grab more Refractors, Playbook Drills &amp; Graded Slabs on the next run!
            </p>

            <div className="mt-4 rounded-xl bg-black/55 border border-white/10 p-3 flex justify-around text-center">
              <div>
                <div className="text-[10px] font-hud uppercase text-slate-400">Best Play</div>
                <div className="font-display text-lg text-cyan-300">
                  {bestPlayThisRun.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-hud uppercase text-slate-400">Reached</div>
                <div className="font-display text-lg text-amber-300">
                  R{roundIdx + 1} • Q{quarter}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStartGame(mode)}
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

      {/* === DECK & PLAYBOOK MODAL === */}
      {modalTab && (
        <DeckAndPlaybookModal
          initialTab={modalTab}
          deck={deck}
          drawPileUids={new Set(drawPile.map((c) => c.uid))}
          comboLevels={comboLevels}
          onClose={() => setModalTab(null)}
        />
      )}

      {/* === 300-CARD COLLECTION BINDER MODAL === */}
      {showBinder && (
        <CollectionBinderModal binder={binder} onClose={() => setShowBinder(false)} />
      )}
    </div>
  );
}
