import { useState, useMemo, useCallback, useDeferredValue } from 'react';
import { useFriendList } from './useFriendList';
import { getFriendDisplayUrl } from '../utils/imageUtils';

const universeMetaCache = new Map();

export const parseUniverseSortKey = (rawUniverse) => {
  const clean = String(rawUniverse || '').trim().replace(/\s+/g, '');
  if (universeMetaCache.has(clean)) {
    return universeMetaCache.get(clean);
  }

  let result;
  if (!clean) {
    result = {
      group: 99,
      bucketKey: 'OTHER',
      bucketLabel: 'Other',
      prefix: 'ZZZ',
      subPrefix: '',
      num: Number.MAX_SAFE_INTEGER,
      suffix: '',
      raw: 'Unknown',
    };
  } else if (/æ/i.test(clean)) {
    const m = clean.match(/^(?:A)?æ(\d*)(.*)$/i);
    result = {
      group: 4,
      bucketKey: 'A_AE',
      bucketLabel: 'Aæ',
      prefix: 'Aæ',
      subPrefix: '',
      num: m && m[1] ? parseFloat(m[1]) : 0,
      suffix: m ? m[2] : '',
      raw: clean,
    };
  } else {
    const match = clean.match(/^([A-Za-z]+)(\d+(?:\.\d+)?)(.*)$/);
    const prefix = match ? match[1].toUpperCase() : clean.toUpperCase();
    const hasNum = Boolean(match && match[2] !== '');
    const num = hasNum ? parseFloat(match[2]) : Number.MAX_SAFE_INTEGER;
    const suffix = match ? match[3] : '';
    const firstLetter = prefix.charAt(0) || clean.charAt(0).toUpperCase();

    if (firstLetter === 'L') {
      const isL1 = prefix === 'L' && num === 1 && (suffix === '' || suffix === '&');
      result = {
        group: isL1 ? 0 : 1,
        bucketKey: isL1 ? 'L1' : 'L_OTHER',
        bucketLabel: isL1 ? 'L1' : 'L',
        prefix,
        subPrefix: '',
        num,
        suffix,
        raw: clean,
      };
    } else if (firstLetter === 'A') {
      const hasAmpersand = clean.includes('&');
      result = {
        group: hasAmpersand ? 3 : 2,
        bucketKey: hasAmpersand ? 'A_AMP' : 'A_NORMAL',
        bucketLabel: hasAmpersand ? 'A&' : 'A',
        prefix,
        subPrefix: '',
        num,
        suffix,
        raw: clean,
      };
    } else {
      result = {
        group: 5,
        bucketKey: `LETTER_${firstLetter}`,
        bucketLabel: firstLetter,
        prefix: firstLetter,
        subPrefix: prefix,
        num,
        suffix,
        raw: clean,
      };
    }
  }

  universeMetaCache.set(clean, result);
  return result;
};

const compareFriendsByUniverse = (a, b) => {
  const keyA = a._uMeta;
  const keyB = b._uMeta;

  if (keyA.group !== keyB.group) return keyA.group - keyB.group;
  if (keyA.prefix !== keyB.prefix) return keyA.prefix.localeCompare(keyB.prefix);
  if (keyA.subPrefix !== keyB.subPrefix) return keyA.subPrefix.localeCompare(keyB.subPrefix);
  if (keyA.num !== keyB.num) return keyA.num - keyB.num;
  if (keyA.suffix !== keyB.suffix) return keyA.suffix.localeCompare(keyB.suffix);

  const orderA = Number(a.sort_order ?? a.friend_id ?? 0);
  const orderB = Number(b.sort_order ?? b.friend_id ?? 0);
  return orderA - orderB;
};

const preGroupSortedFriends = (sortedFriends) => {
  const groups = [];
  const groupsByKey = new Map();

  for (const friend of sortedFriends) {
    const meta = friend._uMeta;
    let bucket = groupsByKey.get(meta.bucketKey);
    if (!bucket) {
      bucket = {
        key: meta.bucketKey,
        label: meta.bucketLabel,
        items: [],
        subUniversesSet: new Set(),
      };
      groupsByKey.set(meta.bucketKey, bucket);
      groups.push(bucket);
    }
    bucket.items.push(friend);
    if (meta.raw) bucket.subUniversesSet.add(meta.raw);
  }

  for (const g of groups) {
    g.totalInGroup = g.items.length;
    g.subUniverseList = Array.from(g.subUniversesSet);
    delete g.subUniversesSet;
  }

  return { groups, groupsByKey };
};

export const slicePrebuiltGroups = (groups, visibleLimit) => {
  if (visibleLimit <= 0 || groups.length === 0) return [];

  const result = [];
  let remaining = visibleLimit;

  for (const g of groups) {
    if (remaining <= 0) break;
    if (g.items.length <= remaining) {
      result.push(g);
      remaining -= g.items.length;
    } else {
      result.push({
        ...g,
        items: g.items.slice(0, remaining),
      });
      remaining = 0;
    }
  }

  return result;
};

export const useFriends = () => {
  const { friendList: friends, loading, error } = useFriendList();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUniverseBucket, setSelectedUniverseBucket] = useState('ALL');
  const [selectedSubUniverse, setSelectedSubUniverse] = useState(null);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  const preparedAll = useMemo(() => {
    if (!Array.isArray(friends) || friends.length === 0) return [];

    return friends.map((friend) => {
      const meta = parseUniverseSortKey(friend.universe);
      const isRebirth = Number(friend.is_rebirth) === 1 || friend.is_rebirth === true;
      const searchBlob =
        friend._searchCombined ||
        `${friend.name || ''} ${friend.universe || ''} ${friend.code || ''}`.toLowerCase();
      const displayImageUrl = getFriendDisplayUrl(
        friend.image_url,
        friend.universe,
        friend.name
      );

      return {
        ...friend,
        image_url: displayImageUrl,
        display_image_url: displayImageUrl,
        _uMeta: meta,
        _isRebirth: isRebirth,
        _searchBlob: searchBlob,
      };
    });
  }, [friends]);

  const searchedFriends = useMemo(() => {
  const term = deferredSearchTerm.trim().toLowerCase();
  if (!term) return preparedAll;

  const searchWords = term.split(/\s+/).filter(Boolean);

  return preparedAll.filter((friend) =>
    searchWords.every((word) => friend._searchBlob.includes(word))
  );
}, [preparedAll, deferredSearchTerm]);

  const { universeFilterOptions, normalIndex, rebirthIndex } = useMemo(() => {
    const normal = [];
    const rebirth = [];
    const filterMap = new Map();

    for (const item of searchedFriends) {
      if (item._isRebirth) {
        rebirth.push(item);
      } else {
        normal.push(item);
      }

      const meta = item._uMeta;
      if (!filterMap.has(meta.bucketKey)) {
        filterMap.set(meta.bucketKey, {
          key: meta.bucketKey,
          label: meta.bucketLabel,
          count: 0,
          sortMeta: meta,
        });
      }
      filterMap.get(meta.bucketKey).count += 1;
    }

    normal.sort(compareFriendsByUniverse);
    rebirth.sort(compareFriendsByUniverse);

    const options = Array.from(filterMap.values()).sort((a, b) => {
      if (a.sortMeta.group !== b.sortMeta.group) return a.sortMeta.group - b.sortMeta.group;
      if (a.sortMeta.prefix !== b.sortMeta.prefix) {
        return a.sortMeta.prefix.localeCompare(b.sortMeta.prefix);
      }
      return a.sortMeta.num - b.sortMeta.num;
    });

    return {
      universeFilterOptions: options,
      normalIndex: preGroupSortedFriends(normal),
      rebirthIndex: preGroupSortedFriends(rebirth),
    };
  }, [searchedFriends]);

  const effectiveBucket = useMemo(() => {
    if (selectedUniverseBucket === 'ALL') return 'ALL';
    if (!deferredSearchTerm.trim()) return selectedUniverseBucket;
    const exists = universeFilterOptions.some((opt) => opt.key === selectedUniverseBucket);
    return exists ? selectedUniverseBucket : 'ALL';
  }, [selectedUniverseBucket, universeFilterOptions, deferredSearchTerm]);

  const { activeNormalGroups, activeRebirthGroups, normalCount, rebirthCount, totalCount } =
    useMemo(() => {
      const filterGroupBySubUniverse = (group) => {
        if (!group) return null;
        if (!selectedSubUniverse) return group;

        const filteredItems = group.items.filter(
          (item) => item._uMeta.raw === selectedSubUniverse
        );
        if (filteredItems.length === 0) return null;

        return {
          ...group,
          items: filteredItems,
          totalInGroup: filteredItems.length,
        };
      };

      if (effectiveBucket === 'ALL' && !selectedSubUniverse) {
        const nCount = normalIndex.groups.reduce((acc, g) => acc + g.totalInGroup, 0);
        const rCount = rebirthIndex.groups.reduce((acc, g) => acc + g.totalInGroup, 0);
        return {
          activeNormalGroups: normalIndex.groups,
          activeRebirthGroups: rebirthIndex.groups,
          normalCount: nCount,
          rebirthCount: rCount,
          totalCount: nCount + rCount,
        };
      }

      if (effectiveBucket === 'ALL' && selectedSubUniverse) {
        const nGroups = normalIndex.groups.map(filterGroupBySubUniverse).filter(Boolean);
        const rGroups = rebirthIndex.groups.map(filterGroupBySubUniverse).filter(Boolean);
        const nCount = nGroups.reduce((acc, g) => acc + g.totalInGroup, 0);
        const rCount = rGroups.reduce((acc, g) => acc + g.totalInGroup, 0);
        return {
          activeNormalGroups: nGroups,
          activeRebirthGroups: rGroups,
          normalCount: nCount,
          rebirthCount: rCount,
          totalCount: nCount + rCount,
        };
      }

      const rawNGroup = normalIndex.groupsByKey.get(effectiveBucket);
      const rawRGroup = rebirthIndex.groupsByKey.get(effectiveBucket);
      const nGroup = filterGroupBySubUniverse(rawNGroup);
      const rGroup = filterGroupBySubUniverse(rawRGroup);

      const nGroups = nGroup ? [nGroup] : [];
      const rGroups = rGroup ? [rGroup] : [];
      const nCount = nGroup ? nGroup.totalInGroup : 0;
      const rCount = rGroup ? rGroup.totalInGroup : 0;

      return {
        activeNormalGroups: nGroups,
        activeRebirthGroups: rGroups,
        normalCount: nCount,
        rebirthCount: rCount,
        totalCount: nCount + rCount,
      };
    }, [normalIndex, rebirthIndex, effectiveBucket, selectedSubUniverse]);

  const toggleUniverseFilter = useCallback((bucketKey) => {
    if (!bucketKey) return;
    setSelectedSubUniverse(null);
    setSelectedUniverseBucket((prev) => (prev === bucketKey ? 'ALL' : bucketKey));
  }, []);

  const toggleSubUniverseFilter = useCallback((subUniverse, parentBucketKey) => {
    if (!subUniverse) return;
    setSelectedSubUniverse((prev) => {
      const next = prev === subUniverse ? null : subUniverse;
      if (next && parentBucketKey) {
        setSelectedUniverseBucket(parentBucketKey);
      }
      return next;
    });
  }, []);

  const selectAllUniverses = useCallback(() => {
    setSelectedSubUniverse(null);
    setSelectedUniverseBucket('ALL');
  }, []);

  return {
    friendList: friends,
    filteredFriends: searchedFriends,
    totalPreparedCount: searchedFriends.length,
    searchTerm,
    setSearchTerm,
    selectedUniverseBucket: effectiveBucket,
    selectedSubUniverse,
    isFilteredByUniverse: effectiveBucket !== 'ALL' || Boolean(selectedSubUniverse),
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
  };
};