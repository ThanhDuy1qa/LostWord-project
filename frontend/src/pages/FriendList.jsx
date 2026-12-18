import React, { useState, useEffect, useRef, useCallback, useMemo, startTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import FriendCard from '../components/FriendCard';
import FriendSelectInput from '../components/FriendSelectInput';
import { getRebirthIconUrl } from '../utils/imageUtils';
import { useFriends, slicePrebuiltGroups } from '../hooks/useFriends';
import { preloadAndDecodeImage } from '../utils/imagePreloader';
import { buildFriendDetailPath } from '../utils/friendSlug';

const REBIRTH_ICON_URL = getRebirthIconUrl();
const BATCH_SIZE = 48;
const GRID_CLASSES =
  'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3 sm:gap-4';

const UniverseGroupBlock = React.memo(
  ({
    group,
    isRebirthSection = false,
    isFiltered = false,
    selectedSubUniverse = null,
    eagerFirstRow = false,
    onSelectUniverse,
    onSelectSubUniverse,
  }) => {
    const anchorId = `${isRebirthSection ? 'rebirth' : 'normal'}-group-${group.key}`;

    return (
      <div
        id={anchorId}
        className={`scroll-mt-24 rounded-2xl overflow-hidden transition-colors ${
          isFiltered
            ? 'bg-[#1A1611]/80 border border-[#C8A464]/85 shadow-[0_6px_24px_rgba(200,164,100,0.18)]'
            : 'bg-[#141210]/65 border border-[#3B332A]/75 shadow-[0_6px_24px_rgba(0,0,0,0.45)]'
        }`}
      >
        {/* Header bar: clicking empty space does NOT clear or toggle the filter */}
        <div
          className={`w-full text-left px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border-b select-none transition-colors ${
            isFiltered
              ? 'bg-gradient-to-r from-[#3A2D1B] via-[#282014] to-[#1A1611] border-[#E6C78A]/80'
              : isRebirthSection
              ? 'bg-gradient-to-r from-[#2B1D38] via-[#21182B] to-[#17131C] border-[#7A548C]/70'
              : 'bg-gradient-to-r from-[#2A2217] via-[#1F1A13] to-[#161411] border-[#C8A464]/50'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => onSelectUniverse(group.key)}
              title={
                isFiltered
                  ? `Currently filtering Universe ${group.label} (Click to show all)`
                  : `Click to filter Universe ${group.label}`
              }
              className="inline-flex items-center gap-2 shrink-0 cursor-pointer group"
            >
              <span
                className={`font-serif font-extrabold text-base sm:text-lg tracking-wider group-hover:underline ${
                  isRebirthSection ? 'text-[#F2D49B]' : 'text-[#E6C78A]'
                }`}
              >
                Universe {group.label}
              </span>
              <span
                className={`text-xs font-sans font-bold px-2.5 py-0.5 rounded-full tabular-nums border ${
                  isRebirthSection
                    ? 'bg-[#9B7EDE]/25 text-[#E8D8F8] border-[#9B7EDE]/40'
                    : 'bg-[#C8A464]/20 text-[#F2D49B] border-[#C8A464]/40'
                }`}
              >
                {group.totalInGroup}
              </span>
            </button>

            {group.subUniverseList.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {group.subUniverseList.map((u) => {
                  const isSubActive = selectedSubUniverse === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSubUniverse(u, group.key);
                      }}
                      title={
                        isSubActive
                          ? `Filtering ${u} (Click to clear sub-universe filter)`
                          : `Click to filter only ${u}`
                      }
                      className={`px-2 py-0.5 rounded border text-[11px] font-sans font-semibold transition-colors cursor-pointer ${
                        isSubActive
                          ? 'bg-[#C8A464] text-[#0D0C0B] border-[#F2D49B]'
                          : 'bg-black/40 hover:bg-[#C8A464]/30 text-[#DFD5C0] hover:text-[#F2D49B] border-white/10 hover:border-[#C8A464]/60'
                      }`}
                    >
                      {u}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectUniverse(group.key)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-sans font-bold border transition-colors cursor-pointer ${
                isFiltered
                  ? 'bg-[#C8A464] text-[#0D0C0B] border-[#F2D49B] hover:bg-[#E6C78A]'
                  : 'bg-black/35 text-[#B5A58A] border-[#3B332A] hover:border-[#C8A464] hover:text-[#E6C78A]'
              }`}
            >
              {isFiltered ? '✕ Clear Filter' : 'Filter Universe'}
            </button>
          </div>
        </div>

        <div className={`p-3.5 sm:p-5 ${GRID_CLASSES}`}>
          {group.items.map((friend, idx) => (
            <div
              key={friend.friend_id}
              onMouseEnter={() => preloadAndDecodeImage(friend.display_image_url)}
            >
              <FriendCard friend={friend} eager={eagerFirstRow && idx < 8} />
            </div>
          ))}
        </div>
      </div>
    );
  }
);

const FriendList = () => {
  const navigate = useNavigate();
  const {
    friendList,
    totalPreparedCount,
    searchTerm,
    setSearchTerm,
    selectedUniverseBucket,
    selectedSubUniverse,
    isFilteredByUniverse,
    universeFilterOptions,
    activeNormalGroups,
    activeRebirthGroups,
    normalCount,
    rebirthCount,
    totalCount,
    toggleUniverseFilter,
    toggleSubUniverseFilter,
    selectAllUniverses,
    loading,
    error,
  } = useFriends();

  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [showFloatingNav, setShowFloatingNav] = useState(false);
  const loadMoreRef = useRef(null);
  const rebirthSectionRef = useRef(null);

  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
  }, [searchTerm, selectedUniverseBucket, selectedSubUniverse]);

  const loadMore = useCallback(() => {
    startTransition(() => {
      setVisibleCount((prev) =>
        prev < totalCount ? Math.min(prev + BATCH_SIZE, totalCount) : prev
      );
    });
  }, [totalCount]);

  useEffect(() => {
    const handleFloatingVisibility = () => {
      setShowFloatingNav(window.scrollY > 360);
    };
    window.addEventListener('scroll', handleFloatingVisibility, { passive: true });
    handleFloatingVisibility();
    return () => window.removeEventListener('scroll', handleFloatingVisibility);
  }, []);

  useEffect(() => {
    if (loading || visibleCount >= totalCount) return;

    const currentTarget = loadMoreRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '800px' }
    );

    if (currentTarget) observer.observe(currentTarget);

    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 1000
      ) {
        loadMore();
      }
    };

    if (document.documentElement.scrollHeight <= window.innerHeight + 400) {
      loadMore();
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (currentTarget) observer.unobserve(currentTarget);
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [loading, visibleCount, totalCount, loadMore]);

  const handleSelectCharacter = useCallback(
    (id, meta) => {
      const matched =
        friendList.find((f) => String(f.friend_id || f.id) === String(id || meta?.id)) || {
          friend_id: id || meta?.id,
          name: meta?.name,
          universe: meta?.universe,
          is_rebirth: meta?.isRebirth ? 1 : 0,
        };

      const detailPath = buildFriendDetailPath(matched);
      const isRebirth =
        Number(matched.is_rebirth) === 1 ||
        matched.is_rebirth === true ||
        Boolean(meta?.isRebirth);

      navigate(detailPath, { state: { initialRebirth: isRebirth } });
    },
    [friendList, navigate]
  );

  const handleClearCharacter = useCallback(() => {
    setSearchTerm('');
  }, [setSearchTerm]);

  const scrollToNormal = () => {
    const el = document.getElementById('section-normal');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToRebirth = () => {
    if (!rebirthCount) return;

    const minCountToShowRebirth = Math.min(normalCount + BATCH_SIZE, totalCount);
    if (visibleCount < minCountToShowRebirth) {
      setVisibleCount(minCountToShowRebirth);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          rebirthSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
      return;
    }

    rebirthSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToUniverseBucket = (bucketKey) => {
    let targetOffset = 0;
    let foundInNormal = false;

    for (const g of activeNormalGroups) {
      if (g.key === bucketKey) {
        foundInNormal = true;
        break;
      }
      targetOffset += g.totalInGroup;
    }

    let isTargetInRebirth = false;
    if (!foundInNormal) {
      for (const g of activeRebirthGroups) {
        if (g.key === bucketKey) {
          isTargetInRebirth = true;
          break;
        }
        targetOffset += g.totalInGroup;
      }
    }

    if (!foundInNormal && !isTargetInRebirth) return;

    const anchorId = `${isTargetInRebirth ? 'rebirth' : 'normal'}-group-${bucketKey}`;
    const minNeeded = Math.min(targetOffset + BATCH_SIZE, totalCount);

    const doScroll = () => {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    if (visibleCount < minNeeded) {
      setVisibleCount(minNeeded);
      requestAnimationFrame(() => {
        requestAnimationFrame(doScroll);
      });
    } else {
      doScroll();
    }
  };

  const normalLimit = Math.min(visibleCount, normalCount);
  const rebirthLimit = Math.max(0, visibleCount - normalCount);
  const displayedTotal = normalLimit + Math.min(rebirthLimit, rebirthCount);

  const visibleNormalGroups = useMemo(
    () => slicePrebuiltGroups(activeNormalGroups, normalLimit),
    [activeNormalGroups, normalLimit]
  );

  const visibleRebirthGroups = useMemo(
    () => slicePrebuiltGroups(activeRebirthGroups, rebirthLimit),
    [activeRebirthGroups, rebirthLimit]
  );

  const spotlightBgUrl =
    activeNormalGroups[0]?.items[0]?.display_image_url ||
    activeRebirthGroups[0]?.items[0]?.display_image_url ||
    '';

  return (
    <div className="relative min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-5 overflow-x-clip">
      {/* DECORATIVE BACKGROUND */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        {spotlightBgUrl && (
          <img
            src={spotlightBgUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-top opacity-15 scale-105 transition-opacity duration-500"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}

        <div
          style={{
            background: `
              radial-gradient(circle at 50% 0%, rgba(200, 164, 100, 0.14) 0%, transparent 55%),
              radial-gradient(circle at 90% 90%, rgba(122, 84, 140, 0.12) 0%, transparent 50%)
            `,
          }}
          className="absolute inset-0"
        />

        <div
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(230, 199, 138, 0.03) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(230, 199, 138, 0.03) 1px, transparent 1px)
            `,
            backgroundSize: '48px 48px',
          }}
          className="absolute inset-0"
        />

        <div className="absolute inset-0 bg-gradient-to-b from-[#0D0C0B]/40 via-transparent to-[#0D0C0B]/85" />
      </div>

      {/* MAIN CONTENT */}
      <div className="relative z-10">
        <h1 className="text-3xl sm:text-4xl font-serif font-bold text-center text-[#E6C78A] mb-6 uppercase tracking-widest drop-shadow-[0_2px_10px_rgba(200,164,100,0.35)]">
          LostWord Characters
        </h1>

        {/* Search bar */}
        <div className="max-w-xl mx-auto mb-5 px-2">
          <FriendSelectInput
            value=""
            friendList={friendList}
            onSearchChange={setSearchTerm}
            onSelect={handleSelectCharacter}
            onClear={handleClearCharacter}
            placeholder="Search character name or universe..."
            accentColor="amber"
            size="lg"
          />
        </div>

        {/* UNIVERSE FILTER & QUICK NAVIGATION */}
        {!loading && !error && totalPreparedCount > 0 && (
          <div className="max-w-[1600px] mx-auto mb-8 px-2 sm:px-4 space-y-3">
            {/* Row 1: Filter by Universe */}
            <div className="bg-[#141210]/85 border border-[#3B332A]/80 rounded-2xl p-3 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#B5A58A] mr-1">
                Filter Universe:
              </span>

              <button
                type="button"
                onClick={selectAllUniverses}
                className={`px-3 py-1 rounded-lg text-xs font-sans font-bold transition-colors cursor-pointer border ${
                  !isFilteredByUniverse
                    ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] shadow-sm'
                    : 'bg-[#1C1A17] text-[#DFD5C0] border-[#3B332A] hover:border-[#C8A464]/70 hover:text-[#E6C78A]'
                }`}
              >
                All ({totalPreparedCount})
              </button>

              {universeFilterOptions.map((opt) => {
                const isActive = selectedUniverseBucket === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleUniverseFilter(opt.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-sans font-bold transition-colors cursor-pointer border ${
                      isActive
                        ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] shadow-sm'
                        : 'bg-[#1C1A17] text-[#E6C78A] border-[#3B332A] hover:border-[#C8A464]/70 hover:bg-[#262119]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                        isActive ? 'bg-black/20 text-[#0D0C0B]' : 'bg-white/10 text-[#B5A58A]'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}

              {selectedSubUniverse && (
                <button
                  type="button"
                  onClick={() => toggleSubUniverseFilter(selectedSubUniverse)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans font-bold bg-[#3A2D1B] text-[#F2D49B] border border-[#C8A464] cursor-pointer"
                  title="Click to clear sub-universe filter"
                >
                  <span>{selectedSubUniverse}</span>
                  <span>✕</span>
                </button>
              )}
            </div>

            {/* Row 2: Quick Jump */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {normalCount > 0 && (
                <button
                  type="button"
                  onClick={scrollToNormal}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C1A17]/90 hover:bg-[#292217] border border-[#C8A464]/70 hover:border-[#E6C78A] text-[#E6C78A] text-xs font-serif font-bold shadow-md transition-colors cursor-pointer"
                >
                  <span>Characters</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#C8A464]/20 text-[#F2D49B] text-[11px] tabular-nums">
                    {normalCount}
                  </span>
                </button>
              )}

              {rebirthCount > 0 && (
                <button
                  type="button"
                  onClick={scrollToRebirth}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#231B2B]/90 hover:bg-[#312240] border border-[#7A548C] hover:border-[#C8A464] text-[#E6C78A] text-xs font-serif font-bold shadow-[0_4px_14px_rgba(122,84,140,0.3)] transition-colors cursor-pointer"
                >
                  <img
                    src={REBIRTH_ICON_URL}
                    alt="Rebirth"
                    className="w-4 h-4 object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <span>Fantasy Rebirth</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#9B7EDE]/25 text-[#E1CCF2] text-[11px] tabular-nums">
                    {rebirthCount}
                  </span>
                  <span className="text-[#C8A464] text-xs">↓</span>
                </button>
              )}

              {!isFilteredByUniverse && universeFilterOptions.length > 1 && (
                <div className="hidden lg:inline-flex items-center gap-1 pl-2 border-l border-[#3B332A]">
                  <span className="text-[11px] text-[#9E917A] mr-1">Quick Jump:</span>
                  {universeFilterOptions.map((opt) => (
                    <button
                      key={`jump-${opt.key}`}
                      type="button"
                      onClick={() => jumpToUniverseBucket(opt.key)}
                      title={`Scroll to Universe ${opt.label}`}
                      className="px-2 py-1 rounded bg-[#181613] hover:bg-[#2A2217] border border-[#3B332A] hover:border-[#C8A464] text-[11px] font-sans font-bold text-[#DFD5C0] hover:text-[#E6C78A] transition-colors cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {error ? (
          <div className="text-red-400 flex justify-center items-center text-lg py-16">
            {error}
          </div>
        ) : loading ? (
          <div className={`max-w-[1600px] mx-auto px-2 sm:px-4 ${GRID_CLASSES}`}>
            {Array.from({ length: BATCH_SIZE }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] rounded-xl bg-[#1C1A17]/60 border border-[#3B332A]/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-12 max-w-[1600px] mx-auto px-2 sm:px-4">
            {/* GROUP 1: STANDARD CHARACTERS */}
            {visibleNormalGroups.length > 0 && (
              <section id="section-normal" className="scroll-mt-6">
                <div className="mb-5 flex items-center gap-3">
                  <h2 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider shrink-0">
                    Characters ({normalCount})
                  </h2>
                  <div className="h-px flex-1 bg-gradient-to-r from-[#C8A464]/60 via-[#3B332A] to-transparent" />
                </div>

                <div className="flex flex-col gap-6">
                  {visibleNormalGroups.map((group, gIdx) => (
                    <UniverseGroupBlock
                      key={group.key}
                      group={group}
                      isRebirthSection={false}
                      isFiltered={isFilteredByUniverse}
                      selectedSubUniverse={selectedSubUniverse}
                      eagerFirstRow={gIdx === 0}
                      onSelectUniverse={toggleUniverseFilter}
                      onSelectSubUniverse={toggleSubUniverseFilter}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* DIVIDER & GROUP 2: FANTASY REBIRTH */}
            {visibleRebirthGroups.length > 0 && (
              <section
                id="section-rebirth"
                ref={rebirthSectionRef}
                className="scroll-mt-6"
              >
                <div className="mb-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-gradient-to-l from-[#9B7EDE]/70 via-[#3B332A] to-transparent" />
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#231B2B]/85 border border-[#7A548C] shadow-[0_4px_16px_rgba(122,84,140,0.3)] shrink-0">
                    <img
                      src={REBIRTH_ICON_URL}
                      alt="Rebirth"
                      className="w-5 h-5 object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <h2 className="text-sm sm:text-base font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
                      Fantasy Rebirth ({rebirthCount})
                    </h2>
                  </div>
                  <div className="h-px flex-1 bg-gradient-to-r from-[#9B7EDE]/70 via-[#3B332A] to-transparent" />
                </div>

                <div className="flex flex-col gap-6">
                  {visibleRebirthGroups.map((group) => (
                    <UniverseGroupBlock
                      key={`rebirth-${group.key}`}
                      group={group}
                      isRebirthSection={true}
                      isFiltered={isFilteredByUniverse}
                      selectedSubUniverse={selectedSubUniverse}
                      eagerFirstRow={false}
                      onSelectUniverse={toggleUniverseFilter}
                      onSelectSubUniverse={toggleSubUniverseFilter}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* LOAD MORE TRIGGER */}
            {displayedTotal < totalCount && (
              <div
                ref={loadMoreRef}
                onClick={loadMore}
                className="h-20 flex flex-col justify-center items-center gap-1.5 text-xs text-[#DFD5C0] cursor-pointer hover:text-[#E6C78A] transition-colors"
              >
                <span>
                  Showing {displayedTotal} / {totalCount} characters (Click or scroll to load 48 more)...
                </span>
              </div>
            )}

            {totalCount === 0 && (
              <div className="text-center text-[#DFD5C0] mt-10 text-lg">
                No matching characters found
                {searchTerm ? (
                  <>
                    {' '}
                    for "<span className="text-[#E6C78A] font-bold">{searchTerm}</span>"
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}
      </div>

      {/* FLOATING QUICK NAVIGATION */}
      {showFloatingNav && !loading && (
        <div className="fixed bottom-5 right-5 z-40 flex flex-wrap items-center justify-end gap-2 max-w-[92vw]">
          {!isFilteredByUniverse && universeFilterOptions.length > 1 && (
            <div className="hidden md:flex items-center gap-1 bg-[#141210]/95 border border-[#3B332A] px-2.5 py-1.5 rounded-full shadow-[0_6px_20px_rgba(0,0,0,0.85)]">
              {universeFilterOptions.map((opt) => (
                <button
                  key={`float-${opt.key}`}
                  type="button"
                  onClick={() => jumpToUniverseBucket(opt.key)}
                  title={`Jump to Universe ${opt.label}`}
                  className="px-2 py-0.5 rounded-full hover:bg-[#C8A464] text-[#DFD5C0] hover:text-[#0D0C0B] text-[11px] font-sans font-bold transition-colors cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {rebirthCount > 0 && (
            <button
              type="button"
              onClick={scrollToRebirth}
              title="Jump to Fantasy Rebirth list"
              className="inline-flex items-center gap-1.5 bg-[#231B2B]/95 hover:bg-[#312240] text-[#E6C78A] border border-[#7A548C] hover:border-[#C8A464] px-3.5 py-2.5 rounded-full text-xs font-serif font-bold shadow-[0_6px_20px_rgba(0,0,0,0.85)] transition-colors cursor-pointer"
            >
              <img
                src={REBIRTH_ICON_URL}
                alt="Rebirth"
                className="w-4 h-4 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span>Rebirth</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll back to top"
            className="bg-[#1C1A17]/95 hover:bg-[#C8A464] text-[#E6C78A] hover:text-[#0D0C0B] border border-[#C8A464] px-3.5 py-2.5 rounded-full text-xs font-serif font-bold shadow-[0_6px_20px_rgba(0,0,0,0.85)] transition-colors cursor-pointer"
          >
            ↑ Top
          </button>
        </div>
      )}
    </div>
  );
};

export default FriendList;