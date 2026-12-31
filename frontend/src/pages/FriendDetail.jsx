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
  applyCloudinaryTransform,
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
import { API_BASE_URL } from '../config/api';

const scCalculatorCache = new Map();
const MAX_SC_CALC_CACHE = 60;
const SC_CALC_CACHE_TTL = 5 * 60 * 1000;

const getCachedCalculator = (scId) => {
  const key = String(scId);
  const entry = scCalculatorCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.time > SC_CALC_CACHE_TTL) {
    scCalculatorCache.delete(key);
    return null;
  }
  return entry.data;
};

const setCachedCalculator = (scId, data) => {
  const key = String(scId);
  if (scCalculatorCache.size >= MAX_SC_CALC_CACHE) {
    const oldestKey = scCalculatorCache.keys().next().value;
    if (oldestKey !== undefined) scCalculatorCache.delete(oldestKey);
  }
  scCalculatorCache.set(key, { data, time: Date.now() });
};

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
  const detailDataRef = useRef(null);
  const pairIdsRef = useRef({ normalId: null, rebirthId: null });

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
    detailDataRef.current = detailData;
  }, [detailData]);

  useEffect(() => {
    pairIdsRef.current = {
      normalId: normalFriend ? String(normalFriend.friend_id || normalFriend.id) : null,
      rebirthId: rebirthFriend ? String(rebirthFriend.friend_id || rebirthFriend.id) : null,
    };
  }, [normalFriend, rebirthFriend]);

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

  const detailId = detailData?.friend_id || detailData?.id;
  const normalId = normalFriend?.friend_id || normalFriend?.id;
  const rebirthId = rebirthFriend?.friend_id || rebirthFriend?.id;

  const isDetailMatchingTarget = Boolean(
    detailId && targetFriendId && String(detailId) === String(targetFriendId)
  );
  const isDetailSamePair = Boolean(
    detailId &&
      ((normalId && String(detailId) === String(normalId)) ||
        (rebirthId && String(detailId) === String(rebirthId)))
  );

  const activeDetail =
    isDetailMatchingTarget || (location.state?.preserveScroll && isDetailSamePair)
      ? detailData
      : null;

  const activeProfile = isDetailMatchingTarget ? detailData : targetFriend || activeDetail || null;

  useEffect(() => {
    if (!location.state?.preserveScroll) {
      setCounterpartDetail(null);
    }
  }, [universe, nameSlug, id, location.state?.preserveScroll]);

  const handleSelectViewMode = useCallback(
    (nextMode) => {
      const savedScrollY = window.scrollY;

      if (nextMode === 'COMPARE') {
        setViewMode('COMPARE');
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
        const currId = detailData ? String(detailData.friend_id || detailData.id) : null;
        const pNormalId = normalFriend ? String(normalFriend.friend_id || normalFriend.id) : null;
        const pRebirthId = rebirthFriend ? String(rebirthFriend.friend_id || rebirthFriend.id) : null;

        if (currId && (currId === pNormalId || currId === pRebirthId)) {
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
      counterpartDetail,
      location.state,
      universe,
      nameSlug,
      navigate,
    ]
  );

  // Tự tải bản đối chiếu khi bật Compare (bao gồm cả trường hợp mở trang với initialCompare: true)
  useEffect(() => {
    if (!isCompareView || !normalFriend || !rebirthFriend) {
      setCompareLoading(false);
      return;
    }

    if (!detailData) {
      setCompareLoading(true);
      return;
    }

    const pNormalId = String(normalFriend.friend_id || normalFriend.id);
    const pRebirthId = String(rebirthFriend.friend_id || rebirthFriend.id);
    const currentLoadedId = String(detailData.friend_id || detailData.id || '');
    if (currentLoadedId !== pNormalId && currentLoadedId !== pRebirthId) {
      setCompareLoading(true);
      return;
    }

    const neededId = currentLoadedId === pNormalId ? pRebirthId : pNormalId;
    if (
      counterpartDetail &&
      String(counterpartDetail.friend_id || counterpartDetail.id) === neededId
    ) {
      setCompareLoading(false);
      return;
    }

    const controller = new AbortController();
    setCompareLoading(true);

    friendService
      .getDetails(neededId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setCounterpartDetail(res);
      })
      .catch((err) => {
        if (!axios.isCancel(err)) console.error('Failed to load Rebirth comparison:', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCompareLoading(false);
      });

    return () => controller.abort();
  }, [isCompareView, normalFriend, rebirthFriend, detailData, counterpartDetail]);

  // Khôi phục đúng vị trí đang lướt sau khi render xong dữ liệu Normal/Rebirth
  useEffect(() => {
    if (loading || !isDetailMatchingTarget || isCompareView) return;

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
  }, [loading, isDetailMatchingTarget, isCompareView, location.state]);

  const rebirthComparison = useMemo(() => {
    if (!detailData || !normalFriend || !rebirthFriend) return null;
    const pNormalId = String(normalFriend.friend_id || normalFriend.id);
    const pRebirthId = String(rebirthFriend.friend_id || rebirthFriend.id);
    const currentId = String(detailData.friend_id || detailData.id || targetFriendId);

    const normalFull =
      currentId === pNormalId
        ? detailData
        : String(counterpartDetail?.friend_id || counterpartDetail?.id) === pNormalId
        ? counterpartDetail
        : null;

    const rebirthFull =
      currentId === pRebirthId
        ? detailData
        : String(counterpartDetail?.friend_id || counterpartDetail?.id) === pRebirthId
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
          const prev = detailDataRef.current;
          const prevId = prev ? String(prev.friend_id || prev.id) : null;
          const { normalId: pNormalId, rebirthId: pRebirthId } = pairIdsRef.current;
          const isPrevCounterpart =
            prevId &&
            prevId !== String(targetFriendId) &&
            (prevId === pNormalId || prevId === pRebirthId);

          if (isPrevCounterpart) {
            setCounterpartDetail(prev);
          }
          setDetailData(res);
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

  const displayName = stripRebirthSuffix(
    activeProfile?.name || decodeURIComponent(nameSlug || '').replace(/[-_]+/g, ' ')
  );
  const displayUniverse = activeProfile?.universe || decodeURIComponent(universe || '');

  const rawDisplayImage = getFriendDisplayUrl(
    activeProfile?.image_url,
    displayUniverse,
    displayName
  );
  const displayImage = rawDisplayImage
    ? applyCloudinaryTransform(rawDisplayImage, 'c_limit,w_480,q_auto:good,f_auto')
    : '';

  const bgImageUrl = useMemo(() => {
    if (!displayName || !displayUniverse) return '';
    const rawBg = normalFriend
      ? getFriendDisplayUrl(
          normalFriend.image_url || activeProfile?.image_url,
          displayUniverse,
          displayName
        )
      : rawDisplayImage;
    return rawBg ? applyCloudinaryTransform(rawBg, 'c_limit,w_960,q_auto:eco,f_auto') : '';
  }, [normalFriend, activeProfile, displayUniverse, displayName, rawDisplayImage]);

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

    const scList = Array.isArray(activeDetail?.spellcards) ? activeDetail.spellcards : [];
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
  }, [activeProfile, activeDetail]);

  const navSections = useMemo(() => {
    if (!activeDetail || isCompareView) return [];
    const items = [{ id: 'section-profile', label: 'Stats & Info' }];
    if (Array.isArray(activeDetail.skills) && activeDetail.skills.length > 0) {
      items.push({ id: 'section-skills', label: `Skills (${activeDetail.skills.length})` });
    }
    if (
      (Array.isArray(activeDetail.ability) && activeDetail.ability.length > 0) ||
      activeDetail.switch_effect
    ) {
      items.push({ id: 'section-ability', label: 'Ability' });
    }
    if (Array.isArray(activeDetail.passives) && activeDetail.passives.length > 0) {
      items.push({ id: 'section-passives', label: `Passives (${activeDetail.passives.length})` });
    }
    if (Array.isArray(activeDetail.spellcards) && activeDetail.spellcards.length > 0) {
      items.push({ id: 'section-spellcards', label: 'Spell Cards' });
      items.push({ id: 'section-recommendations', label: 'Story Cards' });
    }
    return items;
  }, [activeDetail, isCompareView]);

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
    () => (Array.isArray(activeDetail?.spellcards) ? activeDetail.spellcards : []),
    [activeDetail]
  );
  const activeSc = spellcards[activeScTab] || spellcards[0];
  const activeScId = activeSc?.spellcard_id || activeSc?.id;

  useEffect(() => {
    if (!activeScId || isCompareView) {
      setScCalculatorLoading(false);
      return;
    }

    const cached = getCachedCalculator(activeScId);
    if (cached) {
      setScCalculatorMap((prev) => (prev[activeScId] ? prev : { ...prev, [activeScId]: cached }));
      setScCalculatorLoading(false);
      return;
    }

    const controller = new AbortController();
    setScCalculatorLoading(true);

    axios
      .get(`${API_BASE_URL}/calculator/spellcard/${activeScId}?limit=12`, {
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          setCachedCalculator(activeScId, res.data);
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
  }, [activeScId, isCompareView]);

  const activeCalculatorData = activeScId
    ? scCalculatorMap[activeScId] || getCachedCalculator(activeScId)
    : null;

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

  const lineShareMap = useMemo(() => {
    const map = new Map();
    for (const item of lineShareList) {
      map.set(Number(item.line_index), item);
    }
    return map;
  }, [lineShareList]);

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

  const stats = activeDetail?.stats || {};
  const unitTags = Array.isArray(activeDetail?.unit_tags) ? activeDetail.unit_tags : [];
  const skills = Array.isArray(activeDetail?.skills) ? activeDetail.skills : [];
  const abilities = Array.isArray(activeDetail?.ability) ? activeDetail.ability : [];
  const passives = Array.isArray(activeDetail?.passives) ? activeDetail.passives : [];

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
            decoding="async"
            style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
            className="absolute inset-x-0 top-0 w-full h-[125vh] object-cover object-top opacity-60 transition-opacity duration-500 will-change-transform"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-[#0D0C0B]/30 via-[#0D0C0B]/20 to-[#0D0C0B]/65" />

        <div
          style={{
            background: `radial-gradient(circle, ${auraTheme.glow} 0%, transparent 65%)`,
          }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[105vmax] h-[105vmax] transition-all duration-700"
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
      <div className="animate-page-enter relative z-10 bg-[#141210]/15 p-3.5 sm:p-5 rounded-xl border border-[#3B332A]/60 w-full max-w-[1560px] shadow-[0_15px_50px_rgba(0,0,0,0.75)] flex flex-col gap-4 pb-20">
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
                key={REBIRTH_ICON_URL}
                src={REBIRTH_ICON_URL}
                alt="Rebirth"
                loading="lazy"
                decoding="async"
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
                    <div className="aspect-[3/4] w-full h-full bg-[#141210]/65 rounded-xl overflow-hidden border-2 border-[#C8A464]/70 shadow-[0_8px_24px_rgba(0,0,0,0.65)] flex items-center justify-center">
                      {displayImage && (
                        <img
                          key={displayImage}
                          src={displayImage}
                          alt={displayName}
                          decoding="async"
                          fetchPriority="high"
                          className="w-full h-full object-cover object-top transition-opacity duration-300"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                    </div>
                    {isRebirthView && (
                      <img
                        key={REBIRTH_ICON_URL}
                        src={REBIRTH_ICON_URL}
                        alt="Rebirth"
                        loading="lazy"
                        decoding="async"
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

                    {activeProfile?.role && (() => {
                      const roleIconUrl = getRoleIconUrl(activeProfile.role);
                      return (
                        <div className="bg-[#141210]/45 border border-[#3B332A]/75 rounded-lg px-3.5 py-2.5 flex items-center justify-center sm:justify-start gap-3">
                          {roleIconUrl && (
                            <img
                              key={roleIconUrl}
                              src={roleIconUrl}
                              alt={activeProfile.role}
                              loading="lazy"
                              decoding="async"
                              className="w-7 h-7 object-contain shrink-0"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          )}
                          <div className="flex flex-col text-left">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E917A]">
                              Class / Role
                            </span>
                            <span className="text-sm sm:text-base font-serif font-bold text-[#F2ECE1]">
                              {activeProfile.role}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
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
                      {loading && !activeDetail ? (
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
            {!activeDetail ? (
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
                              effectMap={effectMap}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ABILITY */}
                {(abilities.length > 0 || activeDetail.switch_effect) && (
                  <div
                    id="section-ability"
                    className="scroll-mt-16 bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#2E2821]/60 pb-2">
                      <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        Ability
                      </h3>
                    </div>

                    {activeDetail.switch_effect && (
                      <div className="bg-[#141210]/38 border border-[#453C31]/65 rounded-lg p-3">
                        <div className="text-xs font-serif font-semibold text-[#DFD5C0] mb-0.5">
                          Switch Effect
                        </div>
                        <div className="text-sm sm:text-base text-[#E6C78A] font-semibold">
                          {activeDetail.switch_effect}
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
                            {/* Dòng 1 (Meta): #index + Trigger + Target */}
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-extrabold text-[#C8A464]">
                                #{idx + 1}
                              </span>

                              {!isPassiveDefault && (
                                <span className="inline-flex items-center gap-1.5 bg-[#1C1A17]/65 border border-[#5E4673] text-[#D4BEE6] font-bold rounded px-2 py-0.5">
                                  {triggerIconUrl && (
                                    <img
                                      key={triggerIconUrl}
                                      src={triggerIconUrl}
                                      alt={triggerLabel}
                                      loading="lazy"
                                      decoding="async"
                                      className="w-3.5 h-3.5 object-contain shrink-0"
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
                            </div>

                            {/* Dòng 2 (Effect): Icon + Tên Effect + Giá trị + Duration */}
                            <div className="flex flex-wrap items-center gap-1.5 text-sm sm:text-base">
                              {iconUrl && (
                                <img
                                  key={iconUrl}
                                  src={iconUrl}
                                  alt={upperCode}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-5 h-5 object-contain shrink-0"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              )}

                              <span className="font-bold text-[#EDE6D6] break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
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
                                    {activeBarriers.map((bName) => {
                                      const bIconUrl = getBarrierIconUrl(bName);
                                      return (
                                        <span
                                          key={bName}
                                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-bold border bg-[#292217]/70 border-[#C8A464] text-[#E6C78A]"
                                        >
                                          {bIconUrl && (
                                            <img
                                              key={bIconUrl}
                                              src={bIconUrl}
                                              alt={bName}
                                              loading="lazy"
                                              decoding="async"
                                              className="w-4 h-4 object-contain shrink-0"
                                              onError={(e) => {
                                                e.currentTarget.style.display = 'none';
                                              }}
                                            />
                                          )}
                                          <span>{bName}</span>
                                        </span>
                                      );
                                    })}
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
                                              key={stIconUrl}
                                              src={stIconUrl}
                                              alt={st.label}
                                              loading="lazy"
                                              decoding="async"
                                              className="w-3.5 h-3.5 object-contain shrink-0"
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
                            className="bg-[#141210]/38 p-3.5 rounded-lg border border-[#332C24]/70 flex flex-col gap-2 text-sm"
                          >
                            {/* DÒNG 1: Nhãn Passive + Trigger + Target + Chance */}
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-extrabold text-[#C8A464]">
                                Passive {idx + 1}
                              </span>

                              {!isPassiveDefault && (
                                <span className="bg-[#1C1A17]/65 border border-[#6E5836] text-[#E6C78A] font-bold rounded px-2 py-0.5">
                                  {PASSIVE_TRIGGER_LABELS[triggerType] || formatLabel(triggerType)}
                                </span>
                              )}

                              <span className="text-cyan-300 font-bold">
                                [{item.target || 'SELF'}]
                              </span>

                              <span className="text-[#8EC5DB] font-semibold ml-auto">
                                {item.chance ?? 100}% chance
                              </span>
                            </div>

                            {/* DÒNG 2: Icon + Tên Effect + Giá trị + Điều kiện */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {iconUrl && (
                                <img
                                  key={iconUrl}
                                  src={iconUrl}
                                  alt={upperCode}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-5 h-5 object-contain shrink-0"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              )}

                              <span className="font-bold text-[#EDE6D6] break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                                {baseLabel}
                              </span>

                              <span
                                className={`font-extrabold ${
                                  item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
                                }`}
                              >
                                {signedValue}
                              </span>

                              {Number(item.duration) > 0 && (
                                <span className="text-xs text-[#DFD5C0]">
                                  ({item.duration} turn{Number(item.duration) > 1 ? 's' : ''})
                                </span>
                              )}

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
                            </div>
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
                                  effectMap={effectMap}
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
                                  effectMap={effectMap}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-col gap-2">
                          {(activeSc.bullets || activeSc.bullet_lines || []).map((bullet, bIndex) => {
                            const lineShareObj = lineShareMap.get(bIndex + 1);
                            return (
                              <BulletLineCard
                                key={bullet.id || bIndex}
                                bullet={bullet}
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
      {((normalFriend && rebirthFriend) || showBackToTop) && (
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
                  key={REBIRTH_ICON_URL}
                  src={REBIRTH_ICON_URL}
                  alt="Rebirth"
                  loading="lazy"
                  decoding="async"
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
                  key={REBIRTH_ICON_URL}
                  src={REBIRTH_ICON_URL}
                  alt="Compare"
                  loading="lazy"
                  decoding="async"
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
