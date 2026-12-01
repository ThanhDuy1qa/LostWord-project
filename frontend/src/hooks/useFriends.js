import { useState, useEffect, useMemo, useDeferredValue } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const useFriends = () => {
  const [friends, setFriends] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // 🌟 Bổ sung state quản lý lỗi

  // 🌟 Trì hoãn cập nhật từ khóa để ô gõ tìm kiếm không bị lag (React 18+)
  const deferredSearchTerm = useDeferredValue(searchTerm);

  useEffect(() => {
    // 🌟 Tạo bộ hủy Request khi unmount
    const controller = new AbortController();

    const fetchFriends = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await axios.get(`${API_BASE_URL}/friends`, {
          signal: controller.signal // Gắn signal hủy
        });

        // 🌟 Phòng thủ kiểu dữ liệu trả về
        const data = Array.isArray(res.data) 
          ? res.data 
          : (Array.isArray(res.data?.data) ? res.data.data : []);

        setFriends(data);
      } catch (err) {
        if (axios.isCancel(err)) return; // Hủy qua nếu request bị chủ động dừng
        console.error("Lỗi lấy dữ liệu nhân vật:", err);
        setError("Không thể tải danh sách nhân vật.");
        setFriends([]);
      } finally {
        setLoading(false);
      }
    };

    fetchFriends();

    // Cleanup: Hủy request nếu chuyển trang trước khi API xong
    return () => controller.abort();
  }, []);

  const filteredFriends = useMemo(() => {
    if (!Array.isArray(friends) || friends.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();

    // 🌟 Tối ưu: Nếu không gõ từ khóa, trả về mảng gốc ngay lập tức (bỏ qua filter loop)
    if (!term) return friends;

    return friends.filter((friend) => {
      const friendName = friend.name || friend.character_name || '';
      return friendName.toLowerCase().includes(term);
    });
  }, [friends, deferredSearchTerm]);

  return {
    filteredFriends,
    searchTerm,
    setSearchTerm,
    loading,
    error // Trả về error để giao diện hiển thị thông báo nếu cần
  };
};