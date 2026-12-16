import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  ArrowUpDown,
} from 'lucide-react';
import { ArenaAtmosphereCanvas } from './components/ArenaAtmosphereCanvas';
import { ArenaHaloJumbotron } from './components/ArenaHaloJumbotron';
import { CenterComboBanner } from './components/CenterComboBanner';
import { ChromeCard } from './components/ChromeCard';
import { CollectionBinderModal } from './components/CollectionBinderModal';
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
import { MatchupPlaque } from './components/MatchupPlaque';
import { PackRipperModal } from './components/PackRipperModal';
import { SlabPedestal } from './components/SlabPedestal';
import { TitleScreen } from './components/TitleScreen';
import { PACK_CONFIGS } from './data/packs';
import { MODERN_PLAYERS } from './data/players';
import { getNextRefractorTier, REFRACTORS, rollSerialNumber } from './data/refractors';
import { PLAYOFF_RIVALS, QUICK_GAME_RIVAL } from './data/rivals';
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
  const [scoreBurstNonce, setScoreBurstNonce] = useState(0);
  const scoringTimersRef = useRef<number[]>([]);
  const isScoringRef = useRef(false);
  const scoringCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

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
    confetti.reset();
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
    confetti.reset();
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
    setScoreBurstNonce((n) => n + 1);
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
    confetti.reset();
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
              confetti.reset();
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
    <div className="relative min-h-[100dvh] screen-safe arena-court-bg flex flex-col overflow-x-hidden select-none">
      {/* === LAYER 0: FULL-BLEED HIGH-HORIZON PHOTOREALISTIC 3D HERRINGBONE COURT & BRASS LINES === */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="./assets/arena-court-bg.webp"
          alt=""
          fetchPriority="high"
          className="h-full w-full object-cover object-center"
        />
        {/* Clean bottom-dock grounding & subtle top-center depth (leaves corner spotlights & lacquer sheen bright!) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,4,4,0.16) 0%, transparent 18%, transparent 74%, rgba(4,3,3,0.68) 100%)',
          }}
        />
      </div>

      {/* === LAYER 1: 60/120HZ VOLUMETRIC SPOTLIGHT SHAFTS, BOKEH DUST & SCORE EMBERS === */}
      <ArenaAtmosphereCanvas burstNonce={scoreBurstNonce} intense={isScoring} />

      {/* === LAYER 2: FULL-BLEED 3D FLOATING ARENA INTERFACE (ZERO DASHBOARD BOXES) === */}
      <div
        inert={isCourtBlocked || undefined}
        aria-hidden={isCourtBlocked || undefined}
        className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between px-2 sm:px-4 pb-1.5 sm:pb-2 gap-1.5 sm:gap-2 lg:gap-2.5"
      >
        {/* TOP ARENA SKYLINE: FLOATING SMOKED-GLASS PLAQUE + SUSPENDED 3D HALO BOARD + 3D BRASS SLAB PEDESTAL */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-2.5 lg:gap-4 items-start pt-1 lg:pt-0">
          {/* Left Flank: Floating Smoked-Glass Matchup Plaque & Translucent Utility Pills */}
          <div className="lg:col-span-4 lg:pt-4">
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
              onOpenDeck={() => setModalTab('deck')}
              onOpenPlaybook={() => setModalTab('playbook')}
              onOpenBinder={() => setShowBinder(true)}
              onToggleSound={toggleSound}
              onReturnTitle={returnToTitle}
            />
          </div>

          {/* Center Hero: Variation B Sculpted 3D Carbon-Fiber Arena Halo Jumbotron */}
          <div className="lg:col-span-4 flex items-start justify-center">
            <ArenaHaloJumbotron
              score={quarterScore}
              target={currentTarget}
              quarter={quarter}
              isScoring={isScoring}
              lastPlaySlam={lastPlaySlam}
            />
          </div>

          {/* Right Flank: 3D Illuminated Brushed-Brass & Frosted Acrylic Slab Pedestal */}
          <div className="lg:col-span-4 lg:pt-2">
            <SlabPedestal
              slabs={slabs}
              maxSlabs={MAX_SLABS}
              activeSlabIds={isScoring ? new Set<string>() : synergyPreview.activeSlabIds}
              pulsingSlabId={
                currentStep?.sourceType === 'slab' ? currentStep.sourceUid ?? null : null
              }
            />
          </div>
        </div>

        {/* OPEN CENTER COURT: FLOATING SMOKED-GLASS COMBO BANNER DIRECTLY OVER INLAID BRASS HALFCOURT */}
        <div className="relative flex-1 flex flex-col items-center justify-center py-0.5 sm:py-1.5 min-h-[82px] sm:min-h-[120px]">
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
            <div className="relative z-10 w-full overflow-x-auto no-scrollbar sm:overflow-visible">
              <div className="mx-auto w-fit flex flex-nowrap sm:flex-wrap items-center justify-center gap-x-2.5 gap-y-11 pt-11 pb-2 px-3 sm:px-0">
                {scoring.played.map((card) => (
                  <div
                    key={card.uid}
                    ref={(el) => {
                      scoringCardRefs.current[card.uid] = el;
                    }}
                    className="shrink-0 animate-card-pop"
                  >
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
            </div>
          )}
        </div>

        {/* === CONCEPT 1 COURTSIDE FLOATING CONTROLS & SCULPTED BRUSHED-GUNMETAL CARD DOCK === */}
        <div className="flex flex-col gap-1.5 sm:gap-2.5">
          {/* Floating Equal-Height Controls Directly Over the Lacquered Hardwood (Hidden during live scoring to prevent inert clutter & keep 1024/1280/1440 cleanly inside 100dvh) */}
          {!isScoring && (
            <div className="relative z-30 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {/* Desktop Left / Mobile Secondary: Stacked Variation B Smoked-Glass Counter Pills */}
              <div className="order-2 sm:order-1 flex items-center gap-1.5 sm:gap-2">
                <div className="vault-pill h-9 sm:h-12 flex flex-col items-center justify-center rounded-full px-3 sm:px-4">
                  <span className="text-[7.5px] sm:text-[8.5px] font-hud font-bold uppercase tracking-wider text-slate-300 leading-none">
                    Possessions
                  </span>
                  <span className="font-display text-sm sm:text-base text-amber-300 leading-tight tabular-nums">
                    {possessionsLeft}
                  </span>
                </div>
                <div className="vault-pill h-9 sm:h-12 flex flex-col items-center justify-center rounded-full px-3 sm:px-4">
                  <span className="text-[7.5px] sm:text-[8.5px] font-hud font-bold uppercase tracking-wider text-slate-300 leading-none">
                    Subs
                  </span>
                  <span className="font-display text-sm sm:text-base text-cyan-300 leading-tight tabular-nums">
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
                  className={`h-11 sm:h-12 flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-4 sm:px-8 font-display text-sm sm:text-base tracking-wide whitespace-nowrap transition-all ${
                    selectedCards.length > 0 && possessionsLeft > 0
                      ? 'btn-bevel-gold cursor-pointer'
                      : 'btn-bevel-disabled cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>RUN PLAY! ({selectedCards.length}/5)</span>
                </button>

                <button
                  type="button"
                  disabled={selectedCards.length === 0 || subsLeft <= 0}
                  onClick={handleSubstitute}
                  className={`h-11 sm:h-12 flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl px-4 sm:px-7 font-display text-sm sm:text-base tracking-wide uppercase whitespace-nowrap transition-all ${
                    selectedCards.length > 0 && subsLeft > 0
                      ? 'btn-bevel-cyan cursor-pointer'
                      : 'btn-bevel-disabled cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>SUB OUT ({selectedCards.length})</span>
                </button>
              </div>

              {/* Desktop Right / Mobile Secondary: Smoked-Glass Sort & Clear Pills */}
              <div className="order-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSortMode((m) => (m === 'position' ? 'rarity' : 'position'))
                  }
                  className="vault-pill h-9 sm:h-12 flex items-center gap-1.5 rounded-full hover:brightness-125 px-3 sm:px-4 text-[10px] sm:text-[11px] font-hud font-bold uppercase tracking-wider text-slate-100 cursor-pointer transition-all"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-amber-300" />
                  Sort: {sortMode === 'position' ? 'POS' : 'CHROME'}
                </button>
                {selectedUids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playCardSelect(false);
                      setSelectedUids([]);
                    }}
                    className="vault-pill h-9 sm:h-12 rounded-full hover:brightness-125 px-3 sm:px-4 text-[10px] sm:text-[11px] font-hud font-bold uppercase tracking-wider text-slate-200 hover:text-white cursor-pointer transition-all"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Sculpted Brushed-Gunmetal Card Dock — Collapses cleanly into a sleek live status rail during scoring playback */}
          {isScoring ? (
            <div className="gunmetal-rail-dock relative rounded-t-[20px] rounded-b-xl px-3.5 sm:px-6 h-11 sm:h-12 flex items-center justify-between gap-2 sm:gap-3 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-10 top-1.5 h-[2px] rounded-full opacity-65"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(255,236,192,0.55) 28%, rgba(125,211,252,0.48) 72%, transparent 100%)',
                }}
                aria-hidden="true"
              />
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)] animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span className="font-hud text-[9.5px] sm:text-xs font-bold uppercase tracking-[0.16em] sm:tracking-[0.2em] text-amber-200 truncate">
                  LIVE PLAY • {scoring?.played.length ?? 0} ON COURT
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="vault-pill rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 font-hud text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  POSS <strong className="text-amber-300 font-display">{possessionsLeft}</strong>
                </span>
                <span className="vault-pill rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 font-hud text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  SUBS <strong className="text-cyan-300 font-display">{subsLeft}</strong>
                </span>
                <span className="hidden sm:inline-flex vault-pill rounded-full px-3 py-1 font-hud text-[10.5px] font-bold uppercase tracking-wider text-slate-200 tabular-nums">
                  {sortedHand.length} ON BENCH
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
                className="gunmetal-rail-dock pointer-events-none absolute inset-x-0 sm:inset-x-1 bottom-0 h-[76px] sm:h-[90px] rounded-t-[26px] rounded-b-xl overflow-hidden"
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

              {/* Single-Row Card Track (fits 7 cards cleanly at 1024/1280/1440; left-aligned snap-start on iPhone; pt-12 clears lifted emerald halo) */}
              <div className="relative z-10 overflow-x-auto no-scrollbar snap-x snap-proximity scroll-pl-3">
                <div className="mx-auto w-fit flex flex-nowrap items-end gap-x-2 lg:gap-x-1.5 xl:gap-x-2.5 pt-12 pb-4 px-3 sm:px-4 lg:px-2 xl:px-6">
                  {sortedHand.map((card) => (
                    <div key={card.uid} className="shrink-0 snap-start">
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
