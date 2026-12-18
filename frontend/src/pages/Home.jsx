import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { getStoryCardImageUrl } from '../utils/imageUtils';

const BG_CACHE_KEY = 'home_storycard_bg_cache_v1';

// Đọc nhanh ảnh cache để hiển thị tức thì ngay khi vào trang
const getCachedImages = () => {
  try {
    const raw = localStorage.getItem(BG_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
};

const Home = () => {
  const [bgImages, setBgImages] = useState(() => getCachedImages());
  const [layers, setLayers] = useState(() => {
    const cached = getCachedImages();
    if (cached.length > 0) {
      return {
        a: cached[Math.floor(Math.random() * cached.length)],
        b: '',
      };
    }
    return { a: '', b: '' };
  });
  const [activeLayer, setActiveLayer] = useState('a');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  // 1. Tải danh sách Story Cards từ Server và lưu cache
  useEffect(() => {
    let isMounted = true;

    const fetchStoryCards = async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/storycards`);
        const cardsList = Array.isArray(res.data)
          ? res.data
          : res.data?.storycards || res.data?.data || [];

        const images = cardsList
          .map((card) => card.image_url || card.image || card.url)
          .filter((img) => Boolean(img))
          .map((img) => getStoryCardImageUrl(img));

        if (!isMounted || images.length === 0) return;

        setBgImages(images);
        try {
          localStorage.setItem(BG_CACHE_KEY, JSON.stringify(images.slice(0, 60)));
        } catch {
          // Bỏ qua nếu bộ nhớ đầy
        }

        // Nếu chưa có ảnh hiển thị (lần đầu vào web), gán NGAY lập tức không chờ onload
        setLayers((prev) => {
          if (prev.a || prev.b) return prev;
          const firstUrl = images[Math.floor(Math.random() * images.length)];
          return { a: firstUrl, b: '' };
        });
      } catch (error) {
        console.error('Lỗi lấy danh sách hình nền Story Card:', error);
      }
    };

    fetchStoryCards();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Tự động đổi hình ngẫu nhiên mỗi 5 giây (vẫn preload ảnh tiếp theo để chuyển mượt)
  useEffect(() => {
    if (bgImages.length <= 1 || isLightboxOpen) return;

    const interval = setInterval(() => {
      const nextUrl = bgImages[Math.floor(Math.random() * bgImages.length)];

      const imgLoader = new Image();
      imgLoader.src = nextUrl;

      imgLoader.onload = () => {
        setActiveLayer((prev) => {
          const nextLayer = prev === 'a' ? 'b' : 'a';
          setLayers((prevLayers) => ({
            ...prevLayers,
            [nextLayer]: nextUrl,
          }));
          return nextLayer;
        });
      };
    }, 5000);

    return () => clearInterval(interval);
  }, [bgImages, isLightboxOpen]);

  // 3. Hỗ trợ nhấn phím ESC để đóng khung xem ảnh to
  useEffect(() => {
    if (!isLightboxOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen]);

  const activeImageUrl = activeLayer === 'a' ? layers.a : layers.b;

  return (
    <div
      onClick={() => activeImageUrl && setIsLightboxOpen(true)}
      title="Nhấn để xem toàn bộ hình nền"
      className="relative min-h-[calc(100dvh-56px)] sm:min-h-[calc(100dvh-60px)] w-full flex items-center justify-center overflow-hidden bg-[#0d0d11] cursor-zoom-in select-none"
    >
      {/* LỚP ẢNH NỀN A */}
      {layers.a && (
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-[1200ms] ease-out ${
            activeLayer === 'a'
              ? 'opacity-80 scale-100 blur-0'
              : 'opacity-0 scale-110 blur-sm'
          }`}
          style={{
            backgroundImage: `url("${layers.a}")`,
          }}
        />
      )}

      {/* LỚP ẢNH NỀN B */}
      {layers.b && (
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-[1200ms] ease-out ${
            activeLayer === 'b'
              ? 'opacity-80 scale-100 blur-0'
              : 'opacity-0 scale-110 blur-sm'
          }`}
          style={{
            backgroundImage: `url("${layers.b}")`,
          }}
        />
      )}

      {/* Lớp phủ tối giúp chữ dễ đọc trên cả mobile lẫn desktop */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f12]/85 via-[#0f0f12]/35 to-[#0f0f12]/25 pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.48)_0%,transparent_80%)] pointer-events-none" />

      {/* NỘI DUNG TRANG CHỦ */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 text-center px-5 sm:px-6 max-w-4xl mx-auto flex flex-col items-center gap-4 sm:gap-6 cursor-default"
      >
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#e1c16e] via-amber-200 to-[#c09641] font-serif tracking-wide sm:tracking-wider leading-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
          APII LOSTWORD LIBRARY
        </h1>

        <p className="text-gray-100 text-xs sm:text-base md:text-lg max-w-xl sm:max-w-2xl font-normal leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          Hệ thống tra cứu cơ sở dữ liệu chi tiết Nhân Vật, Kỹ Năng, Spell Card và bộ sưu tập Story Card Touhou LostWord đầy đủ nhất.
        </p>

        {/* Gợi ý chạm xem ảnh trên mobile */}
        {activeImageUrl && (
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            className="sm:hidden mt-1 px-3.5 py-1.5 rounded-full bg-black/45 border border-[#c09641]/60 text-[#e6c78a] text-[11px] font-serif tracking-wider backdrop-blur-sm"
          >
            Xem full ảnh nền
          </button>
        )}
      </div>

      {/* KHUNG XEM HÌNH NỀN KÍCH THƯỚC LỚN */}
      {isLightboxOpen && activeImageUrl && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-3 sm:p-8 cursor-zoom-out animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full flex flex-col items-center gap-3 cursor-default"
          >
            <img
              src={activeImageUrl}
              alt="Story Card Full View"
              className="w-full max-h-[80dvh] object-contain rounded-xl border border-[#594B38] shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="bg-[#1C1A17] hover:bg-[#2A251F] text-[#E6C78A] border border-[#594B38] px-5 py-2 rounded-lg text-xs font-serif tracking-wider uppercase transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;