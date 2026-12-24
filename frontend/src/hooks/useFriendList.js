import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { getFriendDisplayUrl } from '../utils/imageUtils';

let cachedFriends = null;
let pendingPromise = null;

const normalizeFriend = (f) => {
  const name = f.name || f.character_name || '';
  return {
    ...f,
    name,
    display_image_url: f.display_image_url || getFriendDisplayUrl(f.image_url, f.universe, name),
    _searchName: name.toLowerCase(),
    _searchCombined: `${name} ${f.universe || ''}`.toLowerCase(),
  };
};
const EMPTY_LIST = [];

export const useFriendList = (externalList = EMPTY_LIST) => {
  const hasExternal = Array.isArray(externalList) && externalList.length > 0;
  const [friendList, setFriendList] = useState(() =>
    hasExternal ? externalList : cachedFriends || []
  );
  const [loading, setLoading] = useState(() => !hasExternal && !cachedFriends);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (hasExternal) {
      setFriendList(externalList);
      setLoading(false);
      return;
    }

    // Nếu đã có sẵn trong RAM cache, không gọi API hay setState lại để tránh re-render khi chuyển tab
    if (cachedFriends) {
      return;
    }

    let isMounted = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    if (!pendingPromise) {
      pendingPromise = friendService
        .getAll(controller.signal)
        .then((res) => {
          const list = Array.isArray(res)
            ? res
            : Array.isArray(res?.data)
            ? res.data
            : [];
          const normalized = list.map(normalizeFriend);
          cachedFriends = normalized;
          return normalized;
        })
        .finally(() => {
          pendingPromise = null;
        });
    }

    pendingPromise
      .then((list) => {
        if (isMounted) {
          setFriendList(list);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted && !axios.isCancel(err)) {
          console.error('Lỗi tải danh sách nhân vật:', err);
          setError('Không thể tải danh sách nhân vật.');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [hasExternal, externalList]);

  const invalidateCache = useCallback(() => {
    cachedFriends = null;
  }, []);

  const updateCachedFriend = useCallback((updater) => {
    setFriendList((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const normalized = Array.isArray(next) ? next.map(normalizeFriend) : next;
      cachedFriends = normalized;
      return normalized;
    });
  }, []);

  return { friendList, setFriendList: updateCachedFriend, loading, error, invalidateCache };
};