import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Lock, Search, ShieldCheck, Sparkles, Star, X } from 'lucide-react';
import { MODERN_PLAYERS, TOTAL_SET_CARDS } from '../data/players';
import { REFRACTORS } from '../data/refractors';
import { NBA_TEAMS } from '../data/teams';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CardInstance, CollectionBinder, PlayerTemplate } from '../types/game';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';

function normalizeSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Lazily built O(1) normalized search index across all 300 players — 0ms cost on Binder open!
let cachedSearchIndex: Map<string, string> | null = null;
function getPlayerSearchIndex(): Map<string, string> {
  if (!cachedSearchIndex) {
    cachedSearchIndex = new Map<string, string>(
      MODERN_PLAYERS.map((p) => {
        const numStr = p.cardNumber ? `#${p.cardNumber}` : '';
        return [
          p.id,
          normalizeSearch(
            `${p.name} ${p.teamName} ${p.teamShort} ${p.playstyle} ${numStr} ${p.cardNumber ?? ''}`
          ),
        ];
      })
    );
  }
  return cachedSearchIndex;
}

interface CollectionBinderModalProps {
  binder: CollectionBinder;
  franchiseStarId?: string | null;
  onSetFranchiseStar?: (playerId: string | null) => void;
  onOpenVaultBackup?: () => void;
  onClose: () => void;
}

type BinderFilter = 'all' | 'collected' | 'missing' | 'rookies' | 'legends' | 'scans';

const PAGE_SIZE = 24;

export const CollectionBinderModal: React.FC<CollectionBinderModalProps> = ({
  binder,
  franchiseStarId = null,
  onSetFranchiseStar,
  onOpenVaultBackup,
  onClose,
}) => {
  const [filter, setFilter] = useState<BinderFilter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(0);
  const [inspectedCard, setInspectedCard] = useState<CardInstance | null>(null);
  const [failedLogoUrls, setFailedLogoUrls] = useState<Set<string>>(() => new Set());
  const binderDialogRef = useRef<HTMLDivElement | null>(null);
  const inspectorDialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(binderDialogRef, true);
  useDialogFocus(inspectorDialogRef, Boolean(inspectedCard));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedCard) {
          setInspectedCard(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedCard, onClose]);

  const stats = useMemo(() => {
    let collected = 0;
    let rookies = 0;
    let legends = 0;
    let refractors = 0;
    let supers = 0;
    for (const p of MODERN_PLAYERS) {
      const entry = binder[p.id];
      if (!entry) continue;
      collected += 1;
      if (p.isRookie) rookies += 1;
      if (p.isLegend) legends += 1;
      if (entry.bestRefractor !== 'base') refractors += 1;
      if (entry.bestRefractor === 'superfractor') supers += 1;
    }
    const pct =
      collected === TOTAL_SET_CARDS
        ? 100
        : Math.min(99, Math.round((collected / TOTAL_SET_CARDS) * 100));
    return { collected, rookies, legends, refractors, supers, pct };
  }, [binder]);

  const filteredPlayers = useMemo(() => {
    const q = normalizeSearch(deferredQuery.trim());
    const searchIndex = q ? getPlayerSearchIndex() : null;
    return MODERN_PLAYERS.filter((p) => {
      const owned = Boolean(binder[p.id]);
      if (filter === 'collected' && !owned) return false;
      if (filter === 'missing' && owned) return false;
      if (filter === 'rookies' && !p.isRookie) return false;
      if (filter === 'legends' && !p.isLegend) return false;
      if (filter === 'scans' && !p.cardArtUrl) return false;
      if (teamFilter !== 'ALL' && p.teamShort !== teamFilter) return false;
      if (q && searchIndex) {
        const haystack = searchIndex.get(p.id) ?? '';
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [binder, filter, teamFilter, deferredQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagePlayers = filteredPlayers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleFilterChange = (next: BinderFilter) => {
    setFilter(next);
    setPage(0);
  };

  const previewMap = useMemo(() => {
    const map = new Map<string, CardInstance>();
    for (const p of MODERN_PLAYERS) {
      const entry = binder[p.id];
      if (!entry) continue;
      const tier = entry.bestRefractor;
      map.set(`binder_${p.id}`, {
        uid: `binder_${p.id}`,
        templateId: p.id,
        template: p,
        refractor: tier,
        serialNumber: REFRACTORS[tier].serialMax ? 1 : undefined,
        bonusPermanentPts: entry.bestBonusPts ?? 0,
        prestigeLevel: entry.bestPrestigeLevel ?? 0,
      });
    }
    return map;
  }, [binder]);

  const handleInspectBinderCard = useCallback(
    (uid: string) => {
      const card = previewMap.get(uid);
      if (!card) return;
      sfx.playCardSelect(true);
      setInspectedCard(card);
    },
    [previewMap]
  );

  const teamOptions = useMemo(
    () => Object.values(NBA_TEAMS).sort((a, b) => a.teamName.localeCompare(b.teamName)),
    []
  );

  return (
    <>
      <div
        ref={binderDialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="2025-26 Topps Chrome Set Binder"
        inert={Boolean(inspectedCard) || undefined}
        aria-hidden={Boolean(inspectedCard) || undefined}
        className={`fixed inset-0 z-50 flex items-center justify-center bg-black/88 ${
          inspectedCard ? '' : 'backdrop-blur-md'
        } modal-safe-backdrop outline-none`}
        onClick={onClose}
      >
        <div
          className="vault-glass relative flex flex-col w-full max-w-6xl h-[92dvh] max-h-full rounded-2xl border-amber-300/35 shadow-[0_0_90px_rgba(251,191,36,0.2)] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col flex-1 min-h-0">
            {/* Header */}
            <div className="flex items-start justify-between gap-2 sm:gap-3 border-b border-amber-200/15 bg-black/65 px-4 sm:px-6 py-2.5 sm:py-3.5 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-b from-[#fff3c4] via-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <h2 className="font-display text-base sm:text-2xl text-white tracking-wide leading-tight">
                      2025-26 TOPPS CHROME BINDER
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-200 font-hud text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 tabular-nums">
                      {stats.collected} / {TOTAL_SET_CARDS} ({stats.pct}%)
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    Complete official 300-card checklist (#1–#300) • Rip packs in any run to unlock new cards &amp; higher Refractors!
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sfx.playButtonClick('ui');
                  onClose();
                }}
                className="vault-pill rounded-lg hover:brightness-125 p-2 text-slate-200 cursor-pointer shrink-0 transition-all"
                aria-label="Close Binder"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content (Progress + Filters + Binder Pocket Grid scroll together on short/landscape screens) */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {/* Progress Bar & Milestone Chips */}
              <div className="px-4 sm:px-6 py-2.5 bg-black/45 border-b border-amber-200/15">
                <div className="h-2.5 w-full rounded-full bg-black/80 overflow-hidden border border-amber-200/20 mb-2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-300 to-emerald-400 transition-all motion-reduce:transition-none duration-500"
                    style={{ width: `${stats.collected === 0 ? 0 : Math.max(2, stats.pct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-hud">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-amber-200/15 text-cyan-200">
                      RCs: <strong>{stats.rookies} / 50</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-amber-300/30 text-amber-200">
                      HOF Legends: <strong>{stats.legends} / 10</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-amber-200/20 text-slate-200">
                      Refractors+: <strong>{stats.refractors}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-yellow-300/40 text-yellow-300">
                      1/1 Superfractors: <strong>{stats.supers}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenVaultBackup && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playButtonClick('ui');
                          onOpenVaultBackup();
                        }}
                        className="vault-pill inline-flex items-center gap-1 rounded-full border-cyan-300/45 px-3 py-1 min-h-[26px] text-[10.5px] font-hud font-bold uppercase tracking-wider text-cyan-200 hover:brightness-125 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>Vault Backup</span>
                      </button>
                    )}
                    <span className="text-slate-400">
                      Showing <strong className="text-white">{filteredPlayers.length}</strong> cards
                    </span>
                  </div>
                </div>
              </div>

              {/* Filters & Search Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-2.5 bg-black/55 border-b border-amber-200/15">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', `All (${TOTAL_SET_CARDS})`],
                      ['collected', `Collected (${stats.collected})`],
                      ['missing', `Missing (${TOTAL_SET_CARDS - stats.collected})`],
                      ['rookies', 'Rookies RC (50)'],
                      ['legends', 'HOF Legends (10)'],
                      ['scans', `Photo Scans (${TOTAL_SET_CARDS})`],
                    ] as Array<[BinderFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => {
                        sfx.playButtonClick('ui');
                        handleFilterChange(key);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-hud font-bold uppercase tracking-wider cursor-pointer transition-all ${
                        filter === key
                          ? 'btn-bevel-gold !border'
                          : 'vault-pill text-slate-200 hover:brightness-125'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    value={teamFilter}
                    onChange={(e) => {
                      setTeamFilter(e.target.value);
                      setPage(0);
                    }}
                    aria-label="Filter by NBA Team"
                    className="w-full sm:w-auto max-w-full rounded-lg border border-amber-200/20 bg-black/75 px-2.5 py-1.5 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-300"
                  >
                    <option value="ALL">All 30 NBA Teams</option>
                    {teamOptions.map((tm) => (
                      <option key={tm.teamShort} value={tm.teamShort}>
                        {tm.teamShort} — {tm.teamName}
                      </option>
                    ))}
                  </select>

                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-amber-200/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search cards by player or card number"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(0);
                      }}
                      placeholder="Search player or #251..."
                      className="w-full rounded-lg border border-amber-200/20 bg-black/75 pl-8 pr-3 py-1.5 text-base sm:text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
                    />
                  </div>
                </div>
              </div>

              {/* Binder Pocket Grid */}
              <div className="px-4 sm:px-6 py-5">
                {pagePlayers.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-12">
                    <Sparkles className="w-10 h-10 text-amber-300/40 mb-3" />
                    <div className="font-display text-lg text-slate-200">
                      No cards match this filter
                    </div>
                    <p className="text-xs mt-1">Try switching tabs or clearing your search.</p>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-center gap-4">
                    {pagePlayers.map((p) => {
                      const entry = binder[p.id];
                      const preview = entry ? previewMap.get(`binder_${p.id}`) : undefined;
                      if (entry && preview) {
                        const isFranchiseStar = franchiseStarId === p.id;
                        return (
                          <div key={p.id} className="relative flex flex-col items-center">
                            <ChromeCard
                              card={preview}
                              compact
                              lazyImage
                              onSelectCard={handleInspectBinderCard}
                            />
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-hud text-slate-300">
                              <span className="text-amber-200 font-bold">#{p.cardNumber}</span>
                              <span>•</span>
                              <span>Pulled ×{entry.count}</span>
                            </div>
                            {isFranchiseStar && (
                              <span className="mt-1 px-2 py-0.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-hud text-[9px] font-extrabold uppercase tracking-wider shadow border border-yellow-100">
                                ★ FRANCHISE STAR
                              </span>
                            )}
                          </div>
                        );
                      }

                      // Empty Collector Binder Sleeve for uncollected cards
                      return (
                        <div
                          key={p.id}
                          className="w-[134px] sm:w-[148px] h-[232px] sm:h-[250px] rounded-xl border border-dashed border-amber-200/20 bg-black/50 p-2.5 sm:p-3 flex flex-col justify-between text-left relative overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/10 text-[10px] font-hud font-bold text-slate-400">
                              #{p.cardNumber}
                              {p.isUpdateSP ? ' SP' : ''}
                            </span>
                            <div className="flex items-center gap-1">
                              {p.isRookie && (
                                <span className="px-1 py-0.5 rounded-sm bg-amber-500/20 border border-amber-400/40 text-amber-300 font-display text-[8px] leading-none">
                                  RC
                                </span>
                              )}
                              {p.isLegend && (
                                <span className="px-1 py-0.5 rounded-sm bg-yellow-400/20 border border-yellow-300/40 text-yellow-200 font-display text-[8px] leading-none">
                                  HOF
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="my-auto flex flex-col items-center text-center">
                            {p.teamLogoUrl && !failedLogoUrls.has(p.teamLogoUrl) ? (
                              <img
                                src={p.teamLogoUrl}
                                alt={p.teamShort}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedLogoUrls((prev) => {
                                    const next = new Set(prev);
                                    if (p.teamLogoUrl) next.add(p.teamLogoUrl);
                                    return next;
                                  })
                                }
                                className="w-12 h-12 object-contain opacity-30 grayscale mb-2"
                              />
                            ) : (
                              <Lock className="w-8 h-8 text-slate-600 mb-2" />
                            )}
                            <div className="font-display text-xs text-slate-300 leading-tight">
                              {p.name}
                            </div>
                            <div className="text-[10px] font-hud text-slate-400 mt-0.5">
                              {p.teamName}
                            </div>
                            <div className="mt-2 px-2 py-0.5 rounded bg-black/70 border border-white/10 text-[9px] font-hud text-slate-300">
                              {p.position} • {p.playstyle}
                            </div>
                          </div>

                          <div className="text-center text-[9px] font-hud uppercase tracking-wider text-slate-400 border-t border-white/10 pt-1.5">
                            Rip Packs to Unlock
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between gap-2 sm:gap-3 border-t border-amber-200/15 bg-black/65 px-3 sm:px-6 py-2.5 shrink-0">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => {
                  sfx.playButtonClick('ui');
                  setPage((p) => Math.max(0, p - 1));
                }}
                className="vault-pill inline-flex items-center gap-1 rounded-full hover:brightness-125 disabled:opacity-40 disabled:cursor-not-allowed px-3 sm:px-3.5 py-1.5 text-xs font-hud font-bold text-slate-100 cursor-pointer transition-all shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev<span className="hidden sm:inline"> Page</span></span>
              </button>

              <div className="text-xs font-hud text-slate-300 text-center">
                Page <strong className="text-amber-300">{safePage + 1}</strong> of{' '}
                <strong>{totalPages}</strong>
              </div>

              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => {
                  sfx.playButtonClick('ui');
                  setPage((p) => Math.min(totalPages - 1, p + 1));
                }}
                className="vault-pill inline-flex items-center gap-1 rounded-full hover:brightness-125 disabled:opacity-40 disabled:cursor-not-allowed px-3 sm:px-3.5 py-1.5 text-xs font-hud font-bold text-slate-100 cursor-pointer transition-all shrink-0"
              >
                <span>Next<span className="hidden sm:inline"> Page</span></span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Size 3D Holo Card Inspector (true top-level viewport sibling outside any backdrop-filter!) */}
      {inspectedCard && (
        <div
          ref={inspectorDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${inspectedCard.template.name}`}
          className="fixed inset-0 z-60 flex items-start justify-center bg-black/85 backdrop-blur-sm modal-safe-backdrop overflow-y-auto outline-none"
          onClick={() => setInspectedCard(null)}
        >
          <div
            className="vault-glass relative my-auto flex flex-col items-center rounded-2xl border-amber-300/45 p-6 shadow-[0_0_70px_rgba(251,191,36,0.28)] max-w-sm w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                setInspectedCard(null);
              }}
              className="vault-pill absolute top-3 right-3 rounded-lg hover:brightness-125 p-1.5 text-slate-200 cursor-pointer"
              aria-label="Close Inspector"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="px-8 text-center text-[11px] font-hud font-bold uppercase tracking-widest text-amber-300 mb-3">
              2025-26 Topps Chrome #{inspectedCard.template.cardNumber}
              {inspectedCard.template.isUpdateSP ? ' (Update SP)' : ''}
            </div>

            <div className="scale-110 my-3">
              <ChromeCard card={inspectedCard} />
            </div>

            <div className="mt-4 text-center">
              <div className="font-display text-lg text-white">
                {inspectedCard.template.name}
              </div>
              <div className="text-xs text-slate-400">
                {inspectedCard.template.teamName} • #{inspectedCard.template.jerseyNumber} •{' '}
                {inspectedCard.template.position}
              </div>
              <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-black/60 border border-amber-200/20 px-3 py-1 text-[11px] font-hud text-cyan-200">
                Best Finish:{' '}
                <strong className="text-amber-300">
                  {REFRACTORS[inspectedCard.refractor].name}
                </strong>
                {(inspectedCard.prestigeLevel ?? 0) > 0 && (
                  <>
                    <span>•</span>
                    <strong className="text-amber-200">★ P{inspectedCard.prestigeLevel}</strong>
                  </>
                )}
                <span>•</span>
                <span>Pulled ×{binder[inspectedCard.templateId]?.count ?? 1}</span>
              </div>

              {onSetFranchiseStar && (
                <div className="mt-3">
                  {franchiseStarId === inspectedCard.templateId ? (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playButtonClick('ui');
                        onSetFranchiseStar(null);
                      }}
                      className="vault-pill inline-flex items-center gap-1.5 rounded-xl border-amber-300/60 px-4 py-2 text-xs font-hud font-bold uppercase tracking-wider text-amber-200 hover:brightness-125 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                      <span>Franchise Star Active (Tap to Clear)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playCardReveal(5);
                        onSetFranchiseStar(inspectedCard.templateId);
                      }}
                      className="btn-bevel-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-display tracking-wide cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>SET AS FRANCHISE STAR</span>
                    </button>
                  )}
                  <p className="mt-1 text-[10px] font-hud text-slate-400">
                    Starts in your 14-card deck every run with full Chrome Vault upgrades!
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
