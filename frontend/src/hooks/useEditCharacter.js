import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { useFriendList } from './useFriendList';
import { buildFriendImageUrl, getFriendDisplayUrl } from '../utils/imageUtils';

export const useEditCharacter = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '', rarity_code: '', universe: '', role: '', image_url: ''
  });
  const [message, setMessage] = useState('');
  const [loadingRarities, setLoadingRarities] = useState(true);

  const [rarityList, setRarityList] = useState([]);
  const { friendList: allFriendsList, setFriendList: setAllFriendsList, loading: loadingFriends } = useFriendList();
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [saveAction, setSaveAction] = useState('next');

  // Lấy danh sách độ hiếm (danh sách nhân vật đã dùng chung cache từ useFriendList)
  useEffect(() => {
    const controller = new AbortController();

    const fetchRarities = async () => {
      try {
        const rarities = await friendService.getRarities(controller.signal);
        setRarityList(rarities || []);
      } catch (error) {
        if (!axios.isCancel(error)) {
          setMessage('❌ Lỗi kết nối đến máy chủ.');
        }
      } finally {
        setLoadingRarities(false);
      }
    };

    fetchRarities();
    return () => controller.abort();
  }, []);

  const l1Names = useMemo(() => {
    const l1Chars = allFriendsList.filter((f) => f.universe === 'L1').map((f) => f.name);
    return [...new Set(l1Chars)];
  }, [allFriendsList]);

  // Đổ dữ liệu vào form & tự động chuẩn hóa đường dẫn ảnh cũ
  useEffect(() => {
    if (allFriendsList.length === 0) return;

    const index = allFriendsList.findIndex((f) => String(f.friend_id) === String(id));
    setCurrentIndex(index);

    if (index !== -1) {
      const charToEdit = allFriendsList[index];
      const normalizedImage = getFriendDisplayUrl(
        charToEdit.image_url,
        charToEdit.universe,
        charToEdit.name
      );

      setFormData({
        name: charToEdit.name || '',
        rarity_code: charToEdit.rarity_code || '',
        universe: charToEdit.universe || '',
        role: charToEdit.role || '',
        image_url: normalizedImage
      });
      setOriginalImageUrl(normalizedImage);
    } else {
      setMessage('❌ Không tìm thấy nhân vật.');
    }
  }, [id, allFriendsList]);

  const handleNavigate = useCallback((direction) => {
    setMessage('');
    if (currentIndex === -1) return;

    if (direction === 'prev' && currentIndex > 0) {
      navigate(`/edit-character/${allFriendsList[currentIndex - 1].friend_id}`);
    } else if (direction === 'next' && currentIndex < allFriendsList.length - 1) {
      navigate(`/edit-character/${allFriendsList[currentIndex + 1].friend_id}`);
    }
  }, [currentIndex, allFriendsList, navigate]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;

    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === 'name' || name === 'universe') {
        updated.image_url = buildFriendImageUrl(updated.name, updated.universe);
      }
      return updated;
    });

    if (name === 'name') setShowSuggestions(value.trim().length > 0);
  }, []);

  const handleSelectName = useCallback((selectedName) => {
    setFormData((prev) => ({
      ...prev,
      name: selectedName,
      image_url: buildFriendImageUrl(selectedName, prev.universe)
    }));
    setShowSuggestions(false);
  }, []);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    try {
      await friendService.updateBasic(id, formData);
      setOriginalImageUrl(formData.image_url);

      // Cập nhật lại cache chung
      setAllFriendsList((prev) =>
        prev.map((f) => (String(f.friend_id) === String(id) ? { ...f, ...formData } : f))
      );

      if (saveAction === 'next') {
        setMessage('✅ Lưu thành công! Đang qua nhân vật kế tiếp...');
        const timer = setTimeout(() => {
          if (currentIndex !== -1 && currentIndex < allFriendsList.length - 1) {
            navigate(`/edit-character/${allFriendsList[currentIndex + 1].friend_id}`);
          } else {
            navigate('/manage-characters');
          }
        }, 1000);
        return () => clearTimeout(timer);
      } else {
        setMessage('✅ Lưu thành công! Đang về trang quản lý...');
        const timer = setTimeout(() => navigate('/manage-characters'), 1000);
        return () => clearTimeout(timer);
      }
    } catch (error) {
      setMessage('❌ Có lỗi xảy ra khi lưu.');
    }
  }, [id, formData, saveAction, currentIndex, allFriendsList, navigate, setAllFriendsList]);

  const filteredNames = useMemo(() => {
    if (!formData.name.trim()) return [];
    const term = formData.name.toLowerCase();
    return l1Names.filter((name) => name.toLowerCase().includes(term));
  }, [l1Names, formData.name]);

  return {
    formData,
    message,
    loading: loadingFriends || loadingRarities,
    currentIndex,
    allFriendsList,
    showSuggestions,
    originalImageUrl,
    saveAction,
    filteredNames,
    rarityList,
    setSaveAction,
    setShowSuggestions,
    handleNavigate,
    handleChange,
    handleSelectName,
    handleSubmit,
    navigate
  };
};