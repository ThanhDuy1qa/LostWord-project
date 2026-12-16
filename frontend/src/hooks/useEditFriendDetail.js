// src/hooks/useEditFriendDetail.js
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import axios from 'axios';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { friendService } from '../services/friendService';
import { storyCardService } from '../services/storyCardService';
import { useFriendList } from './useFriendList';
import {
  getDefaultCharData,
  mapApiToState,
  mapStateToApi,
} from '../utils/friendParsers';

export {
  parseRawStats,
  formatRawStats,
  inferEffectCode,
  matchDictItem,
  FIELD_STAT_OPTIONS,
  parseSkillEffectItems,
  parseAbilityItem,
  formatAbilityToApi,
  parsePassiveItem,
  formatPassiveToApi,
  getDefaultCharData,
  mapApiToState,
  mapStateToApi,
} from '../utils/friendParsers';

const filterNavFriendsList = (list, filterStatus) => {
  if (!Array.isArray(list)) return [];
  if (!filterStatus || filterStatus === 'ALL') return list;

  return list.filter((char) => {
    const missingImg = !char.image_url || char.image_url.trim() === '';
    const missingUniverse = !char.universe || char.universe.trim() === '';
    const missingRole = !char.role || char.role.trim() === '';
    const missingDetails = !char.has_details;
    const incomplete = missingImg || missingUniverse || missingRole || missingDetails;

    if (filterStatus === 'NO_DETAILS') return missingDetails;
    if (filterStatus === 'MISSING_IMAGE') return missingImg;
    if (filterStatus === 'INCOMPLETE') return incomplete;
    return true;
  });
};

const stripRebirthSuffix = (name = '') =>
  String(name)
    .replace(/\s*\(\s*rebirth\s*\)/gi, '')
    .replace(/\s+rebirth\b/gi, '')
    .trim();

export const useEditFriendDetail = (characterIdFromProp = null) => {
  const params = useParams() || {};
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const characterId =
    characterIdFromProp ||
    params.id ||
    params.name_id ||
    params.characterId ||
    params.friendId;
  const filterParam = searchParams.get('filter') || 'ALL';

  const [charData, setCharData] = useState(getDefaultCharData());
  const [effectDict, setEffectDict] = useState([]);
  const { friendList, setFriendList, invalidateCache } = useFriendList();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [autoNext, setAutoNext] = useState(false);

  const originalCharDataRef = useRef(null);
  const effectDictRef = useRef([]);

  const navFriendList = useMemo(() => {
    return filterNavFriendsList(friendList, filterParam);
  }, [friendList, filterParam]);

  // Luôn ưu tiên lấy tên đầy đủ từ bản ghi nhân vật gốc (tránh bị tên rút gọn từ JSON Rebirth ghi đè)
  const resolveFullBaseName = useCallback(
    (fallbackName = '', baseId = null) => {
      if (
        originalCharDataRef.current?.name &&
        !originalCharDataRef.current?.is_rebirth &&
        Number(originalCharDataRef.current?.is_rebirth) !== 1
      ) {
        const origClean = stripRebirthSuffix(originalCharDataRef.current.name);
        if (origClean) return origClean;
      }

      if (baseId) {
        const baseRecord = friendList.find(
          (f) => String(f.friend_id || f.id) === String(baseId)
        );
        if (baseRecord?.name) {
          return stripRebirthSuffix(baseRecord.name);
        }
      }

      return stripRebirthSuffix(fallbackName);
    },
    [friendList]
  );

  const applyCharacterData = useCallback(
    (data, dictOverride = null) => {
      if (!data) return;
      const dict = dictOverride || effectDictRef.current;
      const mapped = mapApiToState(data, dict);

      setCharData((prev) => {
        const incomingCode = (mapped.code || mapped.universe || '').trim();
        const prevCode = (prev.code || prev.universe || '').trim();
        const incomingCleanName = stripRebirthSuffix(mapped.name || '');
        const prevCleanName = stripRebirthSuffix(prev.name || '');

        // Kiểm tra xem dữ liệu search là nạp chi tiết cho nhân vật hiện tại hay đổi sang nhân vật khác
        const isSameCharacter =
          !prevCleanName ||
          (incomingCode.toLowerCase() === prevCode.toLowerCase() &&
            (incomingCleanName.toLowerCase() === prevCleanName.toLowerCase() ||
              prevCleanName.toLowerCase().startsWith(`${incomingCleanName.toLowerCase()} `)));

        const isRebirth = Boolean(
          Number(mapped.is_rebirth) === 1 ||
            mapped.is_rebirth === true ||
            (isSameCharacter && (Number(prev.is_rebirth) === 1 || prev.is_rebirth === true))
        );

        const codeToUse = incomingCode || prevCode;
        const codeLower = codeToUse.toLowerCase();

        // Tìm bản ghi gốc tương ứng trong friendList theo nhân vật được chọn
        const matchedBase = friendList.find((f) => {
          const fCode = (f.universe || f.code || '').trim().toLowerCase();
          const fName = stripRebirthSuffix(f.name || '').toLowerCase();
          const fIsRebirth = Boolean(Number(f.is_rebirth) === 1);
          return (
            fCode === codeLower &&
            !fIsRebirth &&
            (fName === incomingCleanName.toLowerCase() ||
              fName.startsWith(`${incomingCleanName.toLowerCase()} `))
          );
        });

        const matchedRebirth = friendList.find((f) => {
          const fCode = (f.universe || f.code || '').trim().toLowerCase();
          const fName = stripRebirthSuffix(f.name || '').toLowerCase();
          const fIsRebirth = Boolean(Number(f.is_rebirth) === 1);
          return (
            fCode === codeLower &&
            fIsRebirth &&
            (fName === incomingCleanName.toLowerCase() ||
              fName.startsWith(`${incomingCleanName.toLowerCase()} `))
          );
        });

        const baseId = isRebirth
          ? (mapped.base_friend_id ??
              matchedBase?.friend_id ??
              matchedBase?.id ??
              (isSameCharacter ? prev.base_friend_id ?? originalCharDataRef.current?.friend_id : null))
          : null;

        const cleanName = isRebirth
          ? resolveFullBaseName(incomingCleanName || prevCleanName, baseId)
          : (matchedBase?.name ? stripRebirthSuffix(matchedBase.name) : incomingCleanName || prevCleanName);

        const targetRecord = isRebirth ? matchedRebirth : matchedBase;
        const resolvedFriendId =
          targetRecord?.friend_id ??
          targetRecord?.id ??
          mapped.friend_id ??
          (isSameCharacter ? prev.friend_id : null);

        const nextState = {
          ...mapped,
          code: codeToUse,
          universe: codeToUse,
          name: cleanName,
          role: mapped.role || targetRecord?.role || (isSameCharacter ? prev.role : '') || 'Attack',
          rarity_code:
            mapped.rarity_code || targetRecord?.rarity_code || (isSameCharacter ? prev.rarity_code : '') || 'GENERAL',
          image_url:
            targetRecord?.image_url || mapped.image_url || (isSameCharacter ? prev.image_url : '') || '',
          friend_id: resolvedFriendId,
          base_friend_id: baseId,
          is_rebirth: isRebirth,
        };

        if (!isRebirth) {
          originalCharDataRef.current = nextState;
        } else if (matchedBase) {
          originalCharDataRef.current = {
            ...matchedBase,
            name: stripRebirthSuffix(matchedBase.name),
          };
        }

        return nextState;
      });
    },
    [friendList, resolveFullBaseName]
  );

  const loadFriendDetail = useCallback(
    async (targetId, dict = null, signal = null) => {
      try {
        let charResData = null;
        try {
          charResData = await friendService.getDetails(targetId, signal);
        } catch (err1) {
          if (axios.isCancel(err1)) return;
          try {
            charResData = await friendService.getById(targetId, signal);
          } catch (err2) {
            if (axios.isCancel(err2)) return;
            console.error('Lỗi khi tải nhân vật từ API:', err2);
          }
        }

        if (charResData) {
          const parsedData = mapApiToState(
            charResData,
            dict || effectDictRef.current
          );
          const cleanParsed = {
            ...parsedData,
            name: stripRebirthSuffix(parsedData.name || ''),
          };
          setCharData(cleanParsed);
          if (Number(cleanParsed.is_rebirth) !== 1 && !cleanParsed.is_rebirth) {
            originalCharDataRef.current = cleanParsed;
          } else if (!originalCharDataRef.current) {
            originalCharDataRef.current = cleanParsed;
          }
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          console.error('Lỗi lấy chi tiết nhân vật:', err);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    const fetchData = async () => {
      setLoading(true);
      try {
        const dictRes = await storyCardService.getEffectDictionary(
          controller.signal
        );

        let dict = [];
        if (dictRes) {
          dict = [...dictRes].sort(
            (a, b) => (b.effect_name || '').length - (a.effect_name || '').length
          );
        }

        effectDictRef.current = dict;
        setEffectDict(dict);

        if (characterId) {
          await loadFriendDetail(characterId, dict, controller.signal);
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          console.error('Lỗi trong quá trình lấy dữ liệu:', err);
          setMessage('Lỗi kết nối khi tải dữ liệu!');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    return () => {
      controller.abort();
    };
  }, [characterId, loadFriendDetail]);

  const updateCharData = useCallback((field, value) => {
    setCharData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'code') updated.universe = value;
      if (field === 'universe') updated.code = value;
      return updated;
    });
  }, []);

  const getCurrentIndex = useCallback(() => {
    if (!navFriendList.length || !charData) return -1;
    return navFriendList.findIndex(
      (f) =>
        String(f.id) === String(characterId) ||
        String(f.friend_id) === String(characterId) ||
        String(f.friend_id) === String(charData.friend_id) ||
        f.name_id === charData.name_id
    );
  }, [navFriendList, characterId, charData]);

  const goToNextCharacter = useCallback(() => {
    const idx = getCurrentIndex();
    if (idx !== -1 && idx < navFriendList.length - 1) {
      const nextFriend = navFriendList[idx + 1];
      const nextId = nextFriend.id || nextFriend.friend_id || nextFriend.name_id;
      const filterQuery =
        filterParam && filterParam !== 'ALL' ? `?filter=${filterParam}` : '';
      navigate(`/edit-friend-detail/${nextId}${filterQuery}`);
    }
  }, [getCurrentIndex, navFriendList, filterParam, navigate]);

  const goToPrevCharacter = useCallback(() => {
    const idx = getCurrentIndex();
    if (idx > 0) {
      const prevFriend = navFriendList[idx - 1];
      const prevId = prevFriend.id || prevFriend.friend_id || prevFriend.name_id;
      const filterQuery =
        filterParam && filterParam !== 'ALL' ? `?filter=${filterParam}` : '';
      navigate(`/edit-friend-detail/${prevId}${filterQuery}`);
    }
  }, [getCurrentIndex, navFriendList, filterParam, navigate]);

  const setFilterMode = useCallback(
    (newFilter) => {
      if (newFilter === 'ALL') {
        searchParams.delete('filter');
      } else {
        searchParams.set('filter', newFilter);
      }
      setSearchParams(searchParams);
    },
    [searchParams, setSearchParams]
  );

  const currentCode = (charData.code || charData.universe || '')
    .trim()
    .toLowerCase();
  const currentBaseName = stripRebirthSuffix(charData.name || '');
  const isCurrentRebirth = Boolean(
    Number(charData.is_rebirth) === 1 || charData.is_rebirth === true
  );

  const normalCounterpart = friendList.find((f) => {
    if (
      charData.base_friend_id &&
      String(f.friend_id || f.id) === String(charData.base_friend_id)
    ) {
      return true;
    }
    const fCode = (f.code || f.universe || '').trim().toLowerCase();
    const fName = stripRebirthSuffix(f.name || '').toLowerCase();
    const fIsRebirth = Boolean(Number(f.is_rebirth) === 1);
    return (
      fCode === currentCode &&
      fName === currentBaseName.toLowerCase() &&
      !fIsRebirth
    );
  });

  const rebirthCounterpart = friendList.find((f) => {
    if (
      f.base_friend_id &&
      charData.friend_id &&
      String(f.base_friend_id) === String(charData.friend_id)
    ) {
      return true;
    }
    const fCode = (f.code || f.universe || '').trim().toLowerCase();
    const fName = stripRebirthSuffix(f.name || '').toLowerCase();
    const fIsRebirth = Boolean(Number(f.is_rebirth) === 1);
    return (
      fCode === currentCode &&
      fName === currentBaseName.toLowerCase() &&
      fIsRebirth
    );
  });

  const toggleRebirthMode = async (targetRebirthState) => {
    if (targetRebirthState === isCurrentRebirth) return;

    if (targetRebirthState) {
      if (rebirthCounterpart) {
        const rId = rebirthCounterpart.friend_id || rebirthCounterpart.id;
        await loadFriendDetail(rId, effectDictRef.current);
      } else {
        const baseId =
          charData.friend_id ||
          charData.base_friend_id ||
          Number(characterId) ||
          null;
        const cleanName = resolveFullBaseName(charData.name || '', baseId);
        const baseImg =
          originalCharDataRef.current?.image_url || charData.image_url || '';
        const baseRole =
          originalCharDataRef.current?.role || charData.role || 'Attack';
        const baseRarity =
          originalCharDataRef.current?.rarity_code ||
          charData.rarity_code ||
          'GENERAL';

        setCharData((prev) => ({
          ...prev,
          friend_id: null,
          is_rebirth: true,
          base_friend_id: baseId,
          role: baseRole,
          rarity_code: baseRarity,
          image_url: baseImg,
          name: cleanName,
        }));
      }
    } else {
      if (normalCounterpart) {
        const nId = normalCounterpart.friend_id || normalCounterpart.id;
        await loadFriendDetail(nId, effectDictRef.current);
      } else if (charData.base_friend_id) {
        await loadFriendDetail(charData.base_friend_id, effectDictRef.current);
      } else if (originalCharDataRef.current) {
        setCharData(originalCharDataRef.current);
      } else {
        const cleanName = stripRebirthSuffix(charData.name || '');
        setCharData((prev) => ({
          ...prev,
          is_rebirth: false,
          base_friend_id: null,
          name: cleanName,
        }));
      }
    }
  };

  const handleSave = async (options = {}) => {
    setLoading(true);
    setMessage('');
    try {
      const isRebirthMode = Boolean(
        Number(charData.is_rebirth) === 1 || charData.is_rebirth === true
      );
      const baseId =
        charData.base_friend_id ||
        originalCharDataRef.current?.friend_id ||
        Number(characterId) ||
        null;
      const cleanName = isRebirthMode
        ? resolveFullBaseName(charData.name || '', baseId)
        : stripRebirthSuffix(charData.name || '');

      const matchedRebirth =
        rebirthCounterpart ||
        friendList.find((f) => {
          const fCode = (f.universe || f.code || '').trim().toLowerCase();
          const fBase = stripRebirthSuffix(f.name || '').toLowerCase();
          const fIsRebirth = Boolean(Number(f.is_rebirth) === 1);
          return (
            fCode === currentCode &&
            fBase === cleanName.toLowerCase() &&
            fIsRebirth
          );
        });

      const existingRebirthId =
        matchedRebirth?.friend_id || matchedRebirth?.id || null;

      let targetId = isRebirthMode
        ? existingRebirthId ||
          (charData.friend_id && charData.friend_id !== charData.base_friend_id
            ? charData.friend_id
            : null)
        : charData.friend_id || characterId;

      let workingCharData = {
        ...charData,
        name: cleanName,
      };

      if (isRebirthMode && !targetId) {
        const universeCode =
          charData.universe ||
          charData.code ||
          originalCharDataRef.current?.universe ||
          '';
        const inheritedRole =
          charData.role || originalCharDataRef.current?.role || 'Attack';
        const inheritedRarity =
          charData.rarity_code ||
          originalCharDataRef.current?.rarity_code ||
          'GENERAL';
        const inheritedImg =
          originalCharDataRef.current?.image_url || charData.image_url || '';

        const addRes = await friendService.create({
          name: cleanName,
          rarity_code: inheritedRarity,
          universe: universeCode,
          role: inheritedRole,
          image_url: '',
          is_rebirth: 1,
          base_friend_id: baseId,
        });

        if (!addRes || !addRes.friend_id) {
          throw new Error('Không tạo được bản ghi nhân vật Rebirth mới.');
        }

        targetId = addRes.friend_id;
        workingCharData = {
          ...workingCharData,
          friend_id: targetId,
          base_friend_id: baseId,
          role: inheritedRole,
          rarity_code: inheritedRarity,
          image_url: inheritedImg,
          is_rebirth: true,
          name: cleanName,
        };

        setCharData(workingCharData);
        invalidateCache();

        setFriendList((prev) => [
          ...prev,
          {
            friend_id: targetId,
            id: targetId,
            name: cleanName,
            universe: universeCode,
            code: universeCode,
            role: inheritedRole,
            rarity_code: inheritedRarity,
            image_url: inheritedImg,
            is_rebirth: 1,
            base_friend_id: baseId,
            has_details: true,
          },
        ]);
      }

      if (!targetId) {
        setMessage('Không tìm thấy ID / Mã nhân vật để lưu!');
        setLoading(false);
        return;
      }

      const payload = mapStateToApi(workingCharData, effectDictRef.current);
      await friendService.updateDetails(targetId, payload);

      setFriendList((prev) =>
        prev.map((f) =>
          String(f.friend_id || f.id) === String(targetId)
            ? {
                ...f,
                has_details: true,
                name: workingCharData.name,
                universe: workingCharData.universe,
              }
            : f
        )
      );

      setMessage('✅ Lưu chi tiết nhân vật thành công!');

      if (options.forceGoNext || autoNext) {
        setTimeout(() => goToNextCharacter(), 500);
      }
    } catch (err) {
      console.error('Lỗi khi lưu dữ liệu:', err);
      setMessage(
        `Lỗi khi lưu dữ liệu: ${
          err?.response?.data?.details || err.message || ''
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    charData,
    setCharData,
    effectDict,
    friendList,
    loading,
    message,
    autoNext,
    setAutoNext,
    filterParam,
    setFilterMode,
    currentIndex: getCurrentIndex(),
    totalFriends: navFriendList.length,
    isCurrentRebirth,
    hasRebirthVersion: Boolean(rebirthCounterpart || isCurrentRebirth),
    toggleRebirthMode,
    goToNextCharacter,
    goToPrevCharacter,
    applyCharacterData,
    loadLocalCharacter: applyCharacterData,
    updateCharData,
    handleSave,
  };
};