// src/pages/FriendDetail.jsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { storyCardService } from '../services/storyCardService';
import { useFriendList } from '../hooks/useFriendList';
import {
  getFriendDisplayUrl,
  getRoleIconUrl,
  getBarrierIconUrl,
  getRebirthIconUrl,
  toCloudImageUrl,
} from '../utils/imageUtils';
import { stripRebirthSuffix } from '../utils/friendSlug';
import { resolveEffectIcon, ensureWebp } from '../utils/iconResolver';
import {
  STAT_ITEMS_TWO_COLS,
  AURA_BY_ELEMENT,
  AURA_BY_ROLE,
  DEFAULT_AURA,
  BARRIER_STAT_MAP,
  ABILITY_TRIGGER_LABELS,
  PASSIVE_TRIGGER_LABELS,
} from '../constants/friendDetailConfig';
import {
  formatLabel,
  formatNumberClean,
  resolveFriendPairSafe,
  buildFriendRouteUrl,
  buildRebirthComparison,
} from '../utils/friendDetailHelpers';
import SkillEffectsDisplay from '../frienddetail/SkillEffectsDisplay';
import BulletLineCard from '../frienddetail/BulletLineCard';
import RebirthComparisonSection from '../frienddetail/RebirthComparisonSection';
import RecommendedStoryCards from '../frienddetail/RecommendedStoryCards';


const DetailBodySkeleton = () => (
  <div className="flex flex-col gap-5 animate-pulse">
    <div className="bg-[#1C1A17]/30 backdrop-blur-sm p-5 sm:p-6 rounded-xl border border-[#3B332A]/60 flex flex-col gap-4">
      <div className="h-6 w-40 bg-[#2E2821]/70 rounded-md" />
      <div className="grid grid-cols-1 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-[#141210]/40 border border-[#332C24]/60 rounded-xl p-4 flex flex-col gap-3"
          >
            <div className="flex justify-between items-center">
              <div className="h-5 w-48 bg-[#2A241E]/70 rounded" />
              <div className="h-5 w-20 bg-[#2A241E]/70 rounded" />
            </div>
            <div className="h-10 w-full bg-[#1F1B16]/60 rounded-lg" />
            <div className="h-10 w-5/6 bg-[#1F1B16]/60 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

const FriendDetail = () => {
  const { id, universe, nameSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { friendList, loading: listLoading } = useFriendList();

  const bgImgRef = useRef(null);
  const pendingScrollYRef = useRef(null);

  const [viewMode, setViewMode] = useState(
    location.state?.initialCompare
      ? 'COMPARE'
      : location.state?.initialRebirth
      ? 'REBIRTH'
      : 'NORMAL'
  );
  const [compareLoading, setCompareLoading] = useState(false);
  const [counterpartDetail, setCounterpartDetail] = useState(null);

  const [detailData, setDetailData] = useState(null);
  const [effectDict, setEffectDict] = useState([]);
  const [activeScTab, setActiveScTab] = useState(0);
  const [activeSection, setActiveSection] = useState('section-profile');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [scCalculatorMap, setScCalculatorMap] = useState({});
  const [scCalculatorLoading, setScCalculatorLoading] = useState(false);
  const [scOptMode, setScOptMode] = useState('ZERO_BUFF');

  const isRebirthView = viewMode === 'REBIRTH';
  const isCompareView = viewMode === 'COMPARE';

  const effectMap = useMemo(() => {
    const map = new Map();
    for (const item of effectDict) {
      if (item?.effect_code) {
        map.set(String(item.effect_code).toUpperCase(), item);
      }
    }
    return map;
  }, [effectDict]);

  // Chỉ cuộn lên đầu trang khi mở nhân vật mới; giữ nguyên vị trí cuộn nếu chuyển Normal <-> Rebirth
  useEffect(() => {
    if (location.state?.preserveScroll) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id, universe, nameSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  const { normalFriend, rebirthFriend } = useMemo(() => {
    if (universe && nameSlug) {
      return resolveFriendPairSafe(friendList, universe, nameSlug);
    }
    if (id && Array.isArray(friendList)) {
      const found = friendList.find((f) => String(f.friend_id || f.id) === String(id));
      if (found) {
        return resolveFriendPairSafe(friendList, found.universe || found.code, found.name);
      }
    }
    return { normalFriend: null, rebirthFriend: null };
  }, [friendList, universe, nameSlug, id]);

  useEffect(() => {
    const preferRebirth = Boolean(location.state?.initialRebirth);
    const preferCompare = Boolean(location.state?.initialCompare);

    if (preferCompare && normalFriend && rebirthFriend) {
      setViewMode('COMPARE');
    } else if (preferRebirth && rebirthFriend) {
      setViewMode('REBIRTH');
    } else if (
      id &&
      rebirthFriend &&
      String(rebirthFriend.friend_id || rebirthFriend.id) === String(id)
    ) {
      setViewMode('REBIRTH');
    } else {
      setViewMode(!normalFriend && Boolean(rebirthFriend) ? 'REBIRTH' : 'NORMAL');
    }

    // Chỉ reset tab Spell Card khi chuyển sang nhân vật khác hoàn toàn
    if (!location.state?.preserveScroll) {
      setActiveScTab(0);
    }
  }, [universe, nameSlug, id, normalFriend, rebirthFriend, location.state]);

  useEffect(() => {
    const controller = new AbortController();
    storyCardService
      .getEffectDictionary(controller.signal)
      .then((dict) => {
        if (Array.isArray(dict)) setEffectDict(dict);
      })
      .catch((err) => {
        if (!axios.isCancel(err)) console.error('Failed to load effect dictionary:', err);
      });

    return () => controller.abort();
  }, []);

  const targetFriend = useMemo(() => {
    if (isRebirthView && rebirthFriend) return rebirthFriend;
    return normalFriend || rebirthFriend;
  }, [isRebirthView, rebirthFriend, normalFriend]);

  const targetFriendId =
    location.state?.targetFriendId || targetFriend?.friend_id || targetFriend?.id || id;

  useEffect(() => {
    if (!location.state?.preserveScroll) {
      setCounterpartDetail(null);
    }
  }, [universe, nameSlug, id, location.state?.preserveScroll]);

  const handleSelectViewMode = useCallback(
    async (nextMode) => {
      const savedScrollY = window.scrollY;

      if (nextMode === 'COMPARE') {
        setViewMode('COMPARE');
        const normalId = normalFriend?.friend_id || normalFriend?.id;
        const rebirthId = rebirthFriend?.friend_id || rebirthFriend?.id;
        if (!normalId || !rebirthId) return;

        const currentLoadedId = String(detailData?.friend_id || detailData?.id || targetFriendId);
        const neededId = currentLoadedId === String(normalId) ? rebirthId : normalId;

        if (
          counterpartDetail &&
          String(counterpartDetail.friend_id || counterpartDetail.id) === String(neededId)
        ) {
          return;
        }

        setCompareLoading(true);
        try {
          const res = await friendService.getDetails(neededId);
          setCounterpartDetail(res);
        } catch (err) {
          console.error('Failed to load Rebirth comparison:', err);
        } finally {
          setCompareLoading(false);
        }
        return;
      }

      const toRebirth = nextMode === 'REBIRTH';
      const destFriend = toRebirth ? rebirthFriend : normalFriend;
      if (!destFriend) return;

      const nextId = destFriend.friend_id || destFriend.id;
      const wasCompare = viewMode === 'COMPARE';
      pendingScrollYRef.current = savedScrollY;
      setViewMode(nextMode);

      // Nếu bản dữ liệu đích đã được tải sẵn từ lần xem trước hoặc từ Compare thì dùng ngay để tránh giật layout
      if (
        counterpartDetail &&
        String(counterpartDetail.friend_id || counterpartDetail.id) === String(nextId)
      ) {
        if (detailData) {
          setCounterpartDetail(detailData);
        }
        setDetailData(counterpartDetail);
      }

      const targetUrl = buildFriendRouteUrl(destFriend, {
        fallbackUniverse: universe,
        fallbackSlug: nameSlug ? nameSlug.replace(/_/g, '-') : '',
      });

      if (targetUrl) {
        navigate(targetUrl, {
          replace: true,
          state: {
            ...location.state,
            initialRebirth: toRebirth,
            initialCompare: false,
            targetFriendId: nextId,
            preserveScroll: true,
            savedScrollY,
            restoreSectionId: wasCompare ? activeSection : null,
          },
        });
      }
    },
    [
      viewMode,
      activeSection,
      normalFriend,
      rebirthFriend,
      detailData,
      targetFriendId,
      counterpartDetail,
      location.state,
      universe,
      nameSlug,
      navigate,
    ]
  );

  // Khôi phục đúng vị trí đang lướt sau khi render xong dữ liệu Normal/Rebirth
  useEffect(() => {
    if (loading || !detailData || isCompareView) return;

    const targetY =
      pendingScrollYRef.current !== null
        ? pendingScrollYRef.current
        : location.state?.preserveScroll
        ? location.state?.savedScrollY
        : null;

    const restoreSectionId = location.state?.restoreSectionId;

    if (restoreSectionId) {
      pendingScrollYRef.current = null;
      requestAnimationFrame(() => {
        const el = document.getElementById(restoreSectionId);
        if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
      return;
    }

    if (typeof targetY === 'number') {
      pendingScrollYRef.current = null;
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    }
  }, [loading, detailData, isCompareView, location.state]);

  const rebirthComparison = useMemo(() => {
    if (!detailData || !normalFriend || !rebirthFriend) return null;
    const normalId = String(normalFriend.friend_id || normalFriend.id);
    const rebirthId = String(rebirthFriend.friend_id || rebirthFriend.id);
    const currentId = String(detailData.friend_id || detailData.id || targetFriendId);

    const normalFull =
      currentId === normalId
        ? detailData
        : String(counterpartDetail?.friend_id || counterpartDetail?.id) === normalId
        ? counterpartDetail
        : null;

    const rebirthFull =
      currentId === rebirthId
        ? detailData
        : String(counterpartDetail?.friend_id || counterpartDetail?.id) === rebirthId
        ? counterpartDetail
        : null;

    return buildRebirthComparison(normalFull, rebirthFull);
  }, [detailData, counterpartDetail, normalFriend, rebirthFriend, targetFriendId]);

  useEffect(() => {
    if (listLoading && !targetFriendId) return;
    if (!targetFriendId) {
      setLoading(false);
      setError('Character not found.');
      return;
    }

    // Nếu detailData hiện tại đã khớp đúng targetFriendId (đã cache sẵn) thì không cần gọi lại API
    if (
      detailData &&
      String(detailData.friend_id || detailData.id) === String(targetFriendId)
    ) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const fetchDetail = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await friendService.getDetails(targetFriendId, controller.signal);
        if (!controller.signal.aborted) {
          setDetailData((prev) => {
            if (prev && String(prev.friend_id || prev.id) !== String(targetFriendId)) {
              setCounterpartDetail(prev);
            }
            return res;
          });
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          console.error('Failed to load character details:', err);
          setError('Unable to load character details.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchDetail();
    return () => controller.abort();
  }, [listLoading, targetFriendId]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeProfile = useMemo(() => {
    const isDetailMatchingTarget =
      detailData &&
      String(detailData.friend_id || detailData.id || targetFriendId) === String(targetFriendId);
    return isDetailMatchingTarget ? detailData : targetFriend || detailData || null;
  }, [detailData, targetFriend, targetFriendId]);

  const displayName = stripRebirthSuffix(
    activeProfile?.name || decodeURIComponent(nameSlug || '').replace(/[-_]+/g, ' ')
  );
  const displayUniverse = activeProfile?.universe || decodeURIComponent(universe || '');
  const displayImage = getFriendDisplayUrl(
    activeProfile?.image_url,
    displayUniverse,
    displayName
  );

  const bgImageUrl = useMemo(() => {
    if (!displayName || !displayUniverse) return '';
    if (normalFriend) {
      return getFriendDisplayUrl(
        normalFriend.image_url || activeProfile?.image_url,
        displayUniverse,
        displayName
      );
    }
    return displayImage;
  }, [normalFriend, activeProfile, displayUniverse, displayName, displayImage]);

  const resolveStatIcon = useCallback(
    (codes = [], fallbackIcon = '') => {
      for (const code of codes) {
        const found = effectMap.get(code);
        if (found?.icon_up_url) return ensureWebp(found.icon_up_url);
      }
      return fallbackIcon ? toCloudImageUrl(`/image/effect/${fallbackIcon}.webp`) : '';
    },
    [effectMap]
  );

  const auraTheme = useMemo(() => {
    if (!activeProfile) return DEFAULT_AURA;

    const scList = Array.isArray(detailData?.spellcards) ? detailData.spellcards : [];
    const lastWord =
      scList.find((sc) => {
        const typeStr = String(
          sc.card_type || sc.type || sc.spell_type || sc.card_title || sc.title || ''
        ).toUpperCase();
        return Boolean(sc.is_last_word) || typeStr.includes('LAST') || typeStr === 'LW';
      }) || scList[scList.length - 1];

    const bullets = lastWord?.bullets || lastWord?.bullet_lines || [];
    const p0Bullet =
      bullets.find((b) => Number(b.p_cost ?? b.boost_cost ?? b.boost ?? 0) === 0) || bullets[0];

    const rawElement = String(
      p0Bullet?.element || p0Bullet?.element_code || p0Bullet?.element_type || ''
    )
      .toUpperCase()
      .trim()
      .replace(/\s+/g, '_');

    if (rawElement && AURA_BY_ELEMENT[rawElement]) {
      return AURA_BY_ELEMENT[rawElement];
    }

    const rawRole = String(activeProfile.role || '').toUpperCase().trim();
    if (rawRole && AURA_BY_ROLE[rawRole]) {
      return AURA_BY_ROLE[rawRole];
    }

    return DEFAULT_AURA;
  }, [activeProfile, detailData]);

  const navSections = useMemo(() => {
    if (!detailData || isCompareView) return [];
    const items = [{ id: 'section-profile', label: 'Stats & Info' }];
    if (Array.isArray(detailData.skills) && detailData.skills.length > 0) {
      items.push({ id: 'section-skills', label: `Skills (${detailData.skills.length})` });
    }
    if (
      (Array.isArray(detailData.ability) && detailData.ability.length > 0) ||
      detailData.switch_effect
    ) {
      items.push({ id: 'section-ability', label: 'Ability' });
    }
    if (Array.isArray(detailData.passives) && detailData.passives.length > 0) {
      items.push({ id: 'section-passives', label: `Passives (${detailData.passives.length})` });
    }
    if (Array.isArray(detailData.spellcards) && detailData.spellcards.length > 0) {
      items.push({ id: 'section-spellcards', label: 'Spell Cards' });
      items.push({ id: 'section-recommendations', label: 'Story Cards' });
    }
    return items;
  }, [detailData, isCompareView]);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;

      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        if (bgImgRef.current) {
          bgImgRef.current.style.transform = `translate3d(0, ${-Math.min(
            y * 0.18,
            220
          )}px, 0) scale(1.06)`;
        }

        const shouldShowTop = y > 420;
        setShowBackToTop((prev) => (prev !== shouldShowTop ? shouldShowTop : prev));

        if (navSections.length > 0) {
          const offset = 160;
          let currentId = navSections[0].id;
          for (const sec of navSections) {
            const el = document.getElementById(sec.id);
            if (el && el.getBoundingClientRect().top <= offset) {
              currentId = sec.id;
            }
          }
          setActiveSection((prev) => (prev !== currentId ? currentId : prev));
        }

        ticking = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [navSections]);

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    setActiveSection(sectionId);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const spellcards = useMemo(
    () => (Array.isArray(detailData?.spellcards) ? detailData.spellcards : []),
    [detailData]
  );
  const activeSc = spellcards[activeScTab] || spellcards[0];
  const activeScId = activeSc?.spellcard_id || activeSc?.id;

  useEffect(() => {
    if (!activeScId || isCompareView) return;
    if (scCalculatorMap[activeScId]) return;

    const controller = new AbortController();
    setScCalculatorLoading(true);

    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    axios
      .get(`${apiBase}/api/caculator/spellcard/${activeScId}?limit=25`, {
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          setScCalculatorMap((prev) => ({
            ...prev,
            [activeScId]: res.data,
          }));
        }
      })
      .catch((err) => {
        if (!axios.isCancel(err)) {
          console.error('Failed to load Story Card recommendations:', err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setScCalculatorLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeScId, scCalculatorMap, isCompareView]);

  const activeCalculatorData = activeScId ? scCalculatorMap[activeScId] : null;
  const lineShareList = useMemo(() => {
    if (!activeCalculatorData) return [];
    const modeObj =
      scOptMode === 'FULL_BREAK'
        ? activeCalculatorData.full_break
        : scOptMode === 'RAW_DAMAGE'
        ? activeCalculatorData.raw_damage
        : activeCalculatorData.zero_buff;
    return modeObj?.line_contributions || [];
  }, [activeCalculatorData, scOptMode]);

  if (error && !activeProfile) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] flex flex-col justify-center items-center gap-4 p-6 animate-page-enter">
        <p className="text-[#E08B96] font-serif text-lg">{error || 'Character not found.'}</p>
        <Link
          to="/characters"
          className="bg-[#1C1A17] hover:bg-[#29241E] border border-[#C8A464] text-[#E6C78A] px-4 py-2 rounded-lg text-sm font-serif"
        >
          Back to Characters
        </Link>
      </div>
    );
  }

  const stats = detailData?.stats || {};
  const unitTags = Array.isArray(detailData?.unit_tags) ? detailData.unit_tags : [];
  const skills = Array.isArray(detailData?.skills) ? detailData.skills : [];
  const abilities = Array.isArray(detailData?.ability) ? detailData.ability : [];
  const passives = Array.isArray(detailData?.passives) ? detailData.passives : [];

  const spiritPowerIconUrl = resolveStatIcon(['SPIRIT_POWER_UP'], 'SpiritPowerUp');
  const barrierIconUrl = resolveStatIcon(['BARRIER_ADD'], 'BarrierAddUp');

  const REBIRTH_ICON_URL = getRebirthIconUrl();


  const currentModeBadgeLabel =
    scOptMode === 'FULL_BREAK'
      ? 'Full Break'
      : scOptMode === 'RAW_DAMAGE'
      ? 'Raw DMG'
      : '0 Buff';

  return (
    <div className="relative min-h-screen bg-[#0D0C0B] text-[#EDE6D6] px-2.5 sm:px-5 py-3 sm:py-5 flex justify-center overflow-x-clip">
      {/* DECORATIVE BACKGROUND */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        {bgImageUrl && (
          <img
            ref={bgImgRef}
            key={bgImageUrl}
            src={bgImageUrl}
            alt=""
            aria-hidden="true"
            style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
            className="absolute inset-x-0 top-0 w-full h-[125vh] object-cover object-top opacity-60 transition-opacity duration-500 will-change-transform"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-[#0D0C0B]/30 via-[#0D0C0B]/20 to-[#0D0C0B]/65" />

        <div
          style={{ backgroundColor: auraTheme.glow }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[105vmax] h-[105vmax] rounded-full blur-[150px] transition-colors duration-700"
        />

        <div
          style={{
            backgroundImage: `
              linear-gradient(to right, ${auraTheme.grid} 1px, transparent 1px),
              linear-gradient(to bottom, ${auraTheme.grid} 1px, transparent 1px)
            `,
            backgroundSize: '48px 48px',
          }}
          className="absolute inset-0 transition-all duration-700"
        />

        <div className="hidden md:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[135vmax] h-[135vmax] aspect-square will-change-transform">
          <svg
            viewBox="0 0 400 400"
            style={{ color: auraTheme.stroke }}
            className="w-full h-full opacity-[0.045] animate-[spin_120s_linear_infinite] transition-colors duration-700"
            fill="none"
            stroke="currentColor"
          >
            <circle cx="200" cy="200" r="196" strokeWidth="0.9" strokeDasharray="3 3" />
            <circle cx="200" cy="200" r="190" strokeWidth="1.8" />
            <circle cx="200" cy="200" r="176" strokeWidth="1.1" strokeDasharray="10 5" />
            <circle cx="200" cy="200" r="142" strokeWidth="1.4" />
            <circle cx="200" cy="200" r="108" strokeWidth="1.1" strokeDasharray="6 4" />
            <polygon points="200,10 364.5,295 35.5,295" strokeWidth="1.4" />
            <polygon points="200,390 35.5,105 364.5,105" strokeWidth="1.4" />
            <rect x="66" y="66" width="268" height="268" strokeWidth="1" />
            <rect
              x="66"
              y="66"
              width="268"
              height="268"
              strokeWidth="1"
              transform="rotate(45 200 200)"
            />
            <circle cx="200" cy="200" r="70" strokeWidth="1.5" strokeDasharray="5 4" />
            <circle cx="200" cy="200" r="36" strokeWidth="1" />
          </svg>
        </div>
      </div>

      {/* MAIN CONTAINER */}
      <div
        key={`${universe}-${nameSlug}-${id}`}
        className="animate-page-enter relative z-10 bg-[#141210]/15 p-3.5 sm:p-5 rounded-xl border border-[#3B332A]/60 w-full max-w-[1560px] shadow-[0_15px_50px_rgba(0,0,0,0.75)] flex flex-col gap-4 pb-20"
      >
        {/* TOP NAVIGATION */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2E2821]/60">
          <Link
            to="/characters"
            className="bg-[#1C1A17]/55 backdrop-blur-sm hover:bg-[#26221D]/80 border border-[#453C31]/80 hover:border-[#C8A464] text-[#DFD5C0] py-1.5 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors"
          >
            ← Back to Characters
          </Link>

          {isRebirthView && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E6C78A] bg-[#2D1F36]/80 border border-[#7A548C] px-3 py-1 rounded-lg">
              <img
                src={REBIRTH_ICON_URL}
                alt="Rebirth"
                className="w-4 h-4 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span>Rebirth Mode</span>
            </span>
          )}
        </div>

        {/* QUICK SECTION NAV */}
        {navSections.length > 1 && (
          <nav
            aria-label="Quick section navigation"
            className="sticky top-2 z-30 bg-[#141210]/75 backdrop-blur-md border border-[#4A3F32]/80 rounded-xl p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)] flex items-center gap-1.5 overflow-x-auto"
          >
            <span className="hidden sm:inline-block text-[11px] font-serif font-bold uppercase tracking-wider text-[#9E917A] px-2.5 shrink-0">
              Jump to:
            </span>
            {navSections.map((sec) => {
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-serif font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#C8A464] text-[#0D0C0B] shadow-sm'
                      : 'text-[#DFD5C0] hover:bg-[#24201B]/80 hover:text-[#E6C78A]'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* INLINE REBIRTH COMPARISON */}
        {isCompareView ? (
          <RebirthComparisonSection
            loading={compareLoading}
            comparison={rebirthComparison}
            normalName={stripRebirthSuffix(normalFriend?.name || displayName)}
            rebirthName={rebirthFriend?.name || `${displayName} (Rebirth)`}
            effectDict={effectDict}
            effectMap={effectMap}
            onSelectMode={handleSelectViewMode}
          />
        ) : (
          <>
            {/* ROW 1: PROFILE + CHARACTER STATS */}
            <div
              id="section-profile"
              className="scroll-mt-16 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
            >
              <div
                className={`lg:col-span-7 relative overflow-hidden p-4 sm:p-5 rounded-xl border backdrop-blur-sm flex flex-col justify-between gap-3.5 transition-colors duration-300 ${
                  isRebirthView
                    ? 'bg-gradient-to-br from-[#231B2B]/45 via-[#1C1722]/40 to-[#141210]/40 border-[#664675]/80'
                    : 'bg-gradient-to-br from-[#221E19]/40 via-[#1C1A17]/35 to-[#141210]/35 border-[#4A3F32]/70'
                }`}
              >
                <div className="relative z-10 flex flex-col sm:flex-row gap-4 sm:gap-5 items-center sm:items-stretch">
                  <div className="relative w-36 sm:w-44 shrink-0">
                    <div className="aspect-[3/4] w-full h-full bg-[#141210]/65 rounded-xl overflow-hidden border-2 border-[#C8A464]/70 shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
                      <img
                        src={displayImage}
                        alt={displayName}
                        className="w-full h-full object-cover transition-opacity duration-300"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = 'https://via.placeholder.com/300x400?text=No+Image';
                        }}
                      />
                    </div>
                    {isRebirthView && (
                      <img
                        src={REBIRTH_ICON_URL}
                        alt="Rebirth"
                        className="w-9 h-9 object-contain absolute -bottom-2.5 -right-2.5 drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                  </div>

                  <div className="flex-1 flex flex-col justify-between gap-3 w-full text-center sm:text-left">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        {displayUniverse && (
                          <span className="text-xs sm:text-sm font-extrabold text-[#E6C78A] bg-[#292217]/80 border border-[#C8A464]/80 px-3 py-1 rounded-md uppercase tracking-wider shadow-sm">
                            {displayUniverse}
                          </span>
                        )}

                        {activeProfile?.rarity_code && (
                          <span className="text-xs sm:text-sm font-bold text-[#EDE6D6] bg-[#141210]/60 border border-[#4A3F32]/80 px-3 py-1 rounded-md uppercase tracking-wide">
                            {formatLabel(activeProfile.rarity_code)}
                          </span>
                        )}

                        {isRebirthView && (
                          <span className="text-xs font-bold uppercase tracking-wider text-[#E6C78A] bg-[#2D1F36]/80 border border-[#7A548C] px-2.5 py-1 rounded-md">
                            Rebirth
                          </span>
                        )}
                      </div>

                      <h1 className="text-2xl sm:text-3xl lg:text-[32px] leading-tight font-serif font-bold text-[#E6C78A] tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                        {displayName || 'Loading...'}
                      </h1>
                    </div>

                    {activeProfile?.role && (
                      <div className="bg-[#141210]/45 border border-[#3B332A]/75 rounded-lg px-3.5 py-2.5 flex items-center justify-center sm:justify-start gap-3">
                        <img
                          src={getRoleIconUrl(activeProfile.role)}
                          alt={activeProfile.role}
                          className="w-7 h-7 object-contain shrink-0"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <div className="flex flex-col text-left">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E917A]">
                            Class / Role
                          </span>
                          <span className="text-sm sm:text-base font-serif font-bold text-[#F2ECE1]">
                            {activeProfile.role}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {unitTags.length > 0 && (
                  <div className="relative z-10 pt-2.5 border-t border-[#332C24]/60 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-serif font-bold text-[#DFD5C0] uppercase tracking-wider mr-1">
                      Tags:
                    </span>
                    {unitTags.map((tag, tIdx) => (
                      <span
                        key={`${tag}-${tIdx}`}
                        className="inline-flex items-center bg-[#141210]/50 text-[#E6C78A] text-xs font-semibold px-2.5 py-0.5 rounded-md border border-[#453C31]/70"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: CHARACTER STATS */}
              <div className="lg:col-span-5 bg-[#1C1A17]/35 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col justify-between">
                <h3 className="text-sm sm:text-base font-serif font-bold text-[#E6C78A] uppercase tracking-wider mb-3 border-b border-[#2E2821]/65 pb-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                  Character Stats
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5 flex-1">
                  {STAT_ITEMS_TWO_COLS.map(({ key, label }) => (
                    <div
                      key={key}
                      className="bg-[#141210]/40 px-3.5 py-2.5 rounded-lg border border-[#332C24]/70 flex flex-col justify-center"
                    >
                      <div className="text-xs font-bold text-[#B8AE9A] uppercase tracking-wider mb-0.5">
                        {label}
                      </div>
                      {loading && !detailData ? (
                        <div className="h-6 w-20 bg-[#2A241E]/70 rounded animate-pulse mt-0.5" />
                      ) : (
                        <div className="text-lg sm:text-xl text-[#E6C78A] font-extrabold tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                          {Number(stats[key] ?? 0).toLocaleString()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* DETAIL BODY */}
            {!detailData ? (
              <DetailBodySkeleton />
            ) : (
              <div className="flex flex-col gap-4 transition-opacity duration-300 opacity-100">
                {/* SKILL EFFECTS */}
                {skills.length > 0 && (
                  <div
                    id="section-skills"
                    className="scroll-mt-16 bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70"
                  >
                    <h3 className="text-lg sm:text-xl font-serif font-bold text-[#E6C78A] mb-3.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                      Skill Effects
                    </h3>

                    <div className="grid grid-cols-1 gap-3.5">
                      {skills.map((skill, sIdx) => {
                        const isXChange = Boolean(skill.is_x_change);
                        return (
                          <div
                            key={skill.id || skill.skill_index || `skill-${sIdx}`}
                            className={`p-4 rounded-xl border transition-all flex flex-col ${
                              isXChange
                                ? 'bg-[#1B1621]/42 border-[#5E4673]/70'
                                : 'bg-[#141210]/38 border-[#332C24]/70'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between border-b border-[#2E2821]/65 pb-2.5 mb-3 gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-extrabold bg-[#292217]/80 text-[#C8A464] border border-[#6E5836] px-2 py-0.5 rounded-md">
                                  Skill {sIdx + 1}
                                </span>
                                <span
                                  className={`font-serif font-bold text-sm sm:text-base drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
                                    isXChange ? 'text-[#D4BEE6]' : 'text-[#E6C78A]'
                                  }`}
                                >
                                  {skill.skill_name || skill.name || `Skill ${sIdx + 1}`}
                                </span>
                                {isXChange && (
                                  <span className="text-[11px] bg-[#281E30]/80 text-[#D4BEE6] border border-[#5E4673] px-2 py-0.5 rounded font-bold">
                                    X-Change {skill.x_change_from ? `from ${skill.x_change_from}` : ''}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 bg-[#0D0C0B]/55 border border-[#453C31]/80 rounded-md px-2.5 py-1 text-xs">
                                <span className="text-[#C8A464] font-bold">CD:</span>
                                <span className="text-[#E6C78A] font-extrabold tabular-nums">
                                  {skill.cooldown ?? skill.cd ?? 3}
                                </span>
                                <span className="text-[#DFD5C0]">turns</span>
                              </div>
                            </div>

                            <SkillEffectsDisplay
                              effects={skill.effects || []}
                              effectDict={effectDict}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ABILITY */}
                {(abilities.length > 0 || detailData.switch_effect) && (
                  <div
                    id="section-ability"
                    className="scroll-mt-16 bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#2E2821]/60 pb-2">
                      <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        Ability
                      </h3>
                    </div>

                    {detailData.switch_effect && (
                      <div className="bg-[#141210]/38 border border-[#453C31]/65 rounded-lg p-3">
                        <div className="text-xs font-serif font-semibold text-[#DFD5C0] mb-0.5">
                          Switch Effect
                        </div>
                        <div className="text-sm sm:text-base text-[#E6C78A] font-semibold">
                          {detailData.switch_effect}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                      {abilities.map((item, idx) => {
                        const upperCode = String(item.effect_code || '').toUpperCase();
                        const triggerType = String(item.trigger_type || 'PASSIVE').toUpperCase();
                        const isPassiveDefault = triggerType === 'PASSIVE';
                        const isOnBoost = triggerType === 'ON_BOOST';
                        const isOnGraze = triggerType === 'ON_GRAZE';
                        const isBoostOrGraze = isOnBoost || isOnGraze;

                        const isBarrierGroup = upperCode.startsWith('BARRIER_');
                        const isElementGroup =
                          upperCode.startsWith('DMG_TO_') || upperCode.startsWith('DMG_FROM_');
                        const showBarrierValue =
                          upperCode === 'BARRIER_CONVERT_P' || upperCode === 'BARRIER_CONVERT_HP';

                        const dictMatch = effectMap.get(upperCode);
                        const effectLabel = dictMatch?.effect_name || formatLabel(upperCode);
                        const triggerLabel =
                          ABILITY_TRIGGER_LABELS[triggerType] || formatLabel(triggerType);

                        const activeBarriers = (item.barrier_types || '')
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const barrierInfo = BARRIER_STAT_MAP[upperCode];

                        const iconUrl =
                          !isBarrierGroup && !isElementGroup
                            ? resolveEffectIcon({
                                eff: item,
                                dictMatch,
                                dictList: effectDict,
                                context: 'PASSIVE',
                              }).src
                            : '';

                        const triggerIconUrl = isOnBoost
                          ? spiritPowerIconUrl
                          : isOnGraze
                          ? barrierIconUrl
                          : '';

                        const signedValue = `${
                          item.direction === 'DOWN' ? '-' : '+'
                        }${formatNumberClean(item.value ?? 0)}${
                          isElementGroup || upperCode === 'BARRIER_CONVERT_HP' ? '%' : ''
                        }`;

                        return (
                          <div
                            key={idx}
                            className="bg-[#141210]/38 p-3.5 rounded-lg border border-[#332C24]/70 flex flex-col gap-2"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
                              <span className="text-xs sm:text-sm font-extrabold text-[#C8A464]">
                                #{idx + 1}
                              </span>

                              {!isPassiveDefault && (
                                <span className="inline-flex items-center gap-1.5 bg-[#1C1A17]/65 border border-[#5E4673] text-[#D4BEE6] text-xs font-bold rounded px-2.5 py-0.5">
                                  {triggerIconUrl && (
                                    <img
                                      src={triggerIconUrl}
                                      alt={triggerLabel}
                                      className="w-4 h-4 object-contain"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <span>{triggerLabel}</span>
                                </span>
                              )}

                              {!isBarrierGroup && !isElementGroup && item.target && (
                                <span className="text-cyan-300 font-bold">[{item.target}]</span>
                              )}

                              {iconUrl && (
                                <img
                                  src={iconUrl}
                                  alt={upperCode}
                                  className="w-5 h-5 object-contain"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              )}

                              <span className="font-bold text-[#EDE6D6] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                                {effectLabel}
                              </span>

                              {(!isBarrierGroup || showBarrierValue) && (
                                <span
                                  className={`font-extrabold ${
                                    item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
                                  }`}
                                >
                                  {signedValue}
                                </span>
                              )}

                              {!isBoostOrGraze && Number(item.duration) > 0 && (
                                <span className="text-xs sm:text-sm text-[#DFD5C0]">
                                  ({item.duration} turn{Number(item.duration) > 1 ? 's' : ''})
                                </span>
                              )}
                            </div>

                            {isBarrierGroup && (
                              <div className="bg-[#0D0C0B]/45 p-2.5 rounded border border-[#2E2821]/65 flex flex-col gap-2">
                                {activeBarriers.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold text-[#DFD5C0]">
                                      Trigger Anomalies:
                                    </span>
                                    {activeBarriers.map((bName) => (
                                      <span
                                        key={bName}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-bold border bg-[#292217]/70 border-[#C8A464] text-[#E6C78A]"
                                      >
                                        <img
                                          src={getBarrierIconUrl(bName)}
                                          alt={bName}
                                          className="w-4 h-4 object-contain"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                        <span>{bName}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {barrierInfo && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1.5 border-t border-[#26211B]/65">
                                    <span className="text-[#DFD5C0]">{barrierInfo.label}</span>
                                    {barrierInfo.stats.map((st) => {
                                      const stIconUrl = resolveStatIcon(st.codes, st.fallbackIcon);
                                      return (
                                        <span
                                          key={st.label}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold text-xs ${barrierInfo.color}`}
                                        >
                                          {stIconUrl && (
                                            <img
                                              src={stIconUrl}
                                              alt={st.label}
                                              className="w-3.5 h-3.5 object-contain"
                                              onError={(e) => {
                                                e.currentTarget.style.display = 'none';
                                              }}
                                            />
                                          )}
                                          <span>{st.label}</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* PASSIVES */}
                {passives.length > 0 && (
                  <div
                    id="section-passives"
                    className="scroll-mt-16 bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#2E2821]/60 pb-2">
                      <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        Passives ({passives.length})
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                      {passives.map((item, idx) => {
                        const upperCode = String(item.effect_code || '').toUpperCase();
                        const triggerType = String(item.trigger_type || 'PASSIVE').toUpperCase();
                        const isPassiveDefault = triggerType === 'PASSIVE';
                        const isDmgReduction = upperCode === 'DMG_REDUCTION';

                        const dictMatch = effectMap.get(upperCode);
                        const rawIcon =
                          item.direction === 'DOWN' && dictMatch?.icon_down_url
                            ? dictMatch.icon_down_url
                            : dictMatch?.icon_up_url;
                        const iconUrl = ensureWebp(rawIcon);

                        const baseLabel = isDmgReduction
                          ? item.condition_text
                            ? `DMG Reduction from ${item.condition_text}`
                            : 'DMG Reduction from Any DMG'
                          : dictMatch?.effect_name || formatLabel(upperCode);

                        const signedValue = `${
                          item.direction === 'DOWN' ? '-' : '+'
                        }${formatNumberClean(item.value ?? 0)}${isDmgReduction ? '%' : ''}`;

                        return (
                          <div
                            key={idx}
                            className="bg-[#141210]/38 p-3.5 rounded-lg border border-[#332C24]/70 flex flex-wrap items-center gap-2 text-sm"
                          >
                            <span className="text-xs font-extrabold text-[#C8A464]">
                              Passive {idx + 1}
                            </span>

                            {iconUrl && (
                              <img
                                src={iconUrl}
                                alt={upperCode}
                                className="w-5 h-5 object-contain"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}

                            {!isPassiveDefault && (
                              <span className="bg-[#1C1A17]/65 border border-[#6E5836] text-[#E6C78A] text-xs font-bold rounded px-2 py-0.5">
                                {PASSIVE_TRIGGER_LABELS[triggerType] || formatLabel(triggerType)}
                              </span>
                            )}

                            <span className="text-cyan-300 font-bold">
                              [{item.target || 'SELF'}]
                            </span>

                            <span className="font-bold text-[#EDE6D6] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                              {baseLabel}
                            </span>

                            <span
                              className={`font-extrabold ${
                                item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
                              }`}
                            >
                              {signedValue}
                            </span>

                            {!isDmgReduction && item.condition_text && (
                              <span className="text-xs text-[#D4BEE6] bg-[#1C1A17]/65 border border-[#453C31]/80 px-2 py-0.5 rounded">
                                {item.condition_text}
                              </span>
                            )}

                            {item.hp_condition && (
                              <span className="text-xs text-[#F0A8B1] font-bold bg-[#2B1717]/65 border border-[#633232] px-2 py-0.5 rounded">
                                HP {item.hp_condition}
                              </span>
                            )}

                            {Number(item.duration) > 0 && (
                              <span className="text-xs text-[#DFD5C0]">
                                ({item.duration} turn{Number(item.duration) > 1 ? 's' : ''})
                              </span>
                            )}

                            <span className="text-xs text-[#8EC5DB] font-semibold">
                              ({item.chance ?? 100}% chance)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SPELL CARDS & BULLET LINES */}
                {spellcards.length > 0 && (
                  <div
                    id="section-spellcards"
                    className="scroll-mt-14 bg-[#1C1A17]/30 backdrop-blur-sm p-3.5 sm:p-5 rounded-xl border border-[#3B332A]/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        Spell Cards & Bullet Lines
                      </h3>

                      {activeSc && (
                        <span className="bg-[#0D0C0B]/60 border border-[#6E5836] rounded-md px-3 py-1 text-[#E6C78A] font-bold text-xs uppercase">
                          Target: {activeSc.target_type || 'Solo'}
                        </span>
                      )}
                    </div>

                    <div className="flex gap-1.5 border-b border-[#332C24]/65 pb-1.5 mb-3 overflow-x-auto">
                      {spellcards.map((sc, idx) => (
                        <button
                          key={sc.id || idx}
                          type="button"
                          onClick={() => setActiveScTab(idx)}
                          className={`px-3.5 py-1.5 rounded-t-lg font-serif font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
                            activeScTab === idx
                              ? 'bg-[#292217]/85 text-[#E6C78A] border-t-2 border-[#C8A464]'
                              : 'bg-[#0D0C0B]/45 text-[#DFD5C0] hover:text-white'
                          }`}
                        >
                          {sc.card_title || sc.title || sc.name || `Spell Card ${idx + 1}`}
                        </button>
                      ))}
                    </div>

                    {activeSc && (
                      <div
                        key={activeSc.id || activeScTab}
                        className="animate-page-enter flex flex-col gap-3"
                      >
                        {(activeSc.pre_effects?.length > 0 || activeSc.post_effects?.length > 0) && (
                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                            {activeSc.pre_effects?.length > 0 && (
                              <div className="bg-[#1E1A14]/45 p-3 sm:p-3.5 rounded-xl border border-[#7A6038]/85 shadow-md">
                                <h5 className="text-xs sm:text-sm font-serif font-bold text-[#F2D49B] uppercase tracking-wider mb-2">
                                  Pre-Attack Effects
                                </h5>
                                <SkillEffectsDisplay
                                  effects={activeSc.pre_effects}
                                  effectDict={effectDict}
                                />
                              </div>
                            )}

                            {activeSc.post_effects?.length > 0 && (
                              <div className="bg-[#1B1622]/45 p-3 sm:p-3.5 rounded-xl border border-[#6B4E8A]/85 shadow-md">
                                <h5 className="text-xs sm:text-sm font-serif font-bold text-[#E1CCF2] uppercase tracking-wider mb-2">
                                  Post-Attack Effects
                                </h5>
                                <SkillEffectsDisplay
                                  effects={activeSc.post_effects}
                                  effectDict={effectDict}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-col gap-2">
                          {(activeSc.bullets || activeSc.bullet_lines || []).map((bullet, bIndex) => {
                            const lineShareObj = lineShareList.find(
                              (item) => Number(item.line_index) === bIndex + 1
                            );
                            return (
                              <BulletLineCard
                                key={bullet.id || bIndex}
                                bullet={bullet}
                                bIndex={bIndex}
                                effectMap={effectMap}
                                effectDict={effectDict}
                                lineShareObj={lineShareObj}
                                modeBadgeLabel={currentModeBadgeLabel}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* RECOMMENDED STORY CARDS */}
                <RecommendedStoryCards
                  spellcards={spellcards}
                  activeScTab={activeScTab}
                  onChangeScTab={setActiveScTab}
                  activeCalculatorData={activeCalculatorData}
                  loading={scCalculatorLoading}
                  scOptMode={scOptMode}
                  onChangeOptMode={setScOptMode}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* FLOATING RIGHT-CORNER CONTROLS (REBIRTH SWITCHER + BACK TO TOP) */}
      {(normalFriend && rebirthFriend || showBackToTop) && (
        <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
          {normalFriend && rebirthFriend && (
            <div
              role="group"
              aria-label="Character form switcher"
              className="flex items-center gap-1 bg-[#141210]/90 backdrop-blur-md p-1.5 rounded-full border border-[#C8A464]/75 shadow-[0_8px_28px_rgba(0,0,0,0.9)]"
            >
              <button
                type="button"
                onClick={() => handleSelectViewMode('NORMAL')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'NORMAL'
                    ? 'bg-[#C8A464] text-[#0D0C0B] shadow'
                    : 'text-[#B8AE9A] hover:text-[#EDE6D6]'
                }`}
              >
                Normal
              </button>

              <button
                type="button"
                onClick={() => handleSelectViewMode('REBIRTH')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'REBIRTH'
                    ? 'bg-[#C8A464] text-[#0D0C0B] shadow'
                    : 'text-[#E6C78A] hover:bg-[#24201B]'
                }`}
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

              <button
                type="button"
                onClick={() => handleSelectViewMode('COMPARE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'COMPARE'
                    ? 'bg-[#7A548C] text-white shadow'
                    : 'text-[#D4BEE6] hover:bg-[#231B2B]'
                }`}
              >
                <img
                  src={REBIRTH_ICON_URL}
                  alt="Compare"
                  className="w-3.5 h-3.5 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <span>Compare</span>
              </button>
            </div>
          )}

          {showBackToTop && (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll back to top"
              className="bg-[#1C1A17]/90 hover:bg-[#C8A464] text-[#E6C78A] hover:text-[#0D0C0B] border border-[#C8A464] px-3.5 py-2 rounded-full text-xs font-serif font-bold shadow-[0_6px_20px_rgba(0,0,0,0.85)] backdrop-blur-md transition-all cursor-pointer"
            >
              ↑ Top
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default FriendDetail;