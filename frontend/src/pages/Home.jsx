import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const Home = () => {
  const [bgImages, setBgImages] = useState([]);
  // Dùng 2 lớp ảnh (A và B) để chuyển cảnh đan xen (Cross-fade), loại bỏ khoảng đen
  const [layers, setLayers] = useState({ a: '', b: '' });
  const [activeLayer, setActiveLayer] = useState('a');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  // 1. Chuẩn hóa đường dẫn hình ảnh Story Card
  const getFullImageUrl = (imgUrl) => {
    if (!imgUrl) return '';
    let path = String(imgUrl).trim();

    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }

    if (!/\.(webp|png|jpg|jpeg)$/i.test(path)) {
      path = `${path}.webp`;
    }

    if (!path.startsWith('/')) {
      path = `/image/storycard/${path}`;
    }

    return path;
  };

  // 2. Tải danh sách Story Cards từ Server
  useEffect(() => {
    let isMounted = true;

    const fetchStoryCards = async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/storycards`);
        const cardsList = Array.isArray(res.data)
          ? res.data
          : (res.data?.storycards || res.data?.data || []);

        const images = cardsList
          .map((card) => card.image_url || card.image || card.url)
          .filter((img) => Boolean(img))
          .map((img) => getFullImageUrl(img));

        if (isMounted && images.length > 0) {
          setBgImages(images);

          // Tải trước ảnh đầu tiên trước khi hiển thị
          const firstUrl = images[Math.floor(Math.random() * images.length)];
          const preloadImg = new Image();
          preloadImg.src = firstUrl;
          preloadImg.onload = () => {
            if (!isMounted) return;
            setLayers({ a: firstUrl, b: '' });
            setActiveLayer('a');
          };
        }
      } catch (error) {
        console.error('Lỗi lấy danh sách hình nền Story Card:', error);
      }
    };

    fetchStoryCards();
    return () => {
      isMounted = false;
    };
  }, []);

  // 3. Tự động đổi hình ngẫu nhiên mỗi 5 giây (Tạm dừng khi đang mở xem hình to)
  useEffect(() => {
    if (bgImages.length <= 1 || isLightboxOpen) return;

    const interval = setInterval(() => {
      const nextUrl = bgImages[Math.floor(Math.random() * bgImages.length)];

      // Tải ngầm ảnh kế tiếp vào bộ nhớ trước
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

  // 4. Hỗ trợ nhấn phím ESC để đóng khung xem ảnh to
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
      className="relative min-h-[calc(100vh-80px)] flex items-center justify-center overflow-hidden bg-[#0d0d11] cursor-zoom-in select-none"
    >
      {/* 🌟 LỚP ẢNH NỀN A (Sáng hơn + Hiệu ứng Zoom & Làm nét rõ rệt khi chuyển) */}
      {layers.a && (
        <div
          className={`absolute inset-0 bg-cover bg-center transition-all duration-[1200ms] ease-out ${
            activeLayer === 'a'
              ? 'opacity-80 scale-100 blur-0'
              : 'opacity-0 scale-110 blur-sm'
          }`}
          style={{
            backgroundImage: `url("${layers.a}")`,
          }}
        />
      )}

      {/* 🌟 LỚP ẢNH NỀN B */}
      {layers.b && (
        <div
          className={`absolute inset-0 bg-cover bg-center transition-all duration-[1200ms] ease-out ${
            activeLayer === 'b'
              ? 'opacity-80 scale-100 blur-0'
              : 'opacity-0 scale-110 blur-sm'
          }`}
          style={{
            backgroundImage: `url("${layers.b}")`,
          }}
        />
      )}

      {/* LỚP PHỦ NHẸ ĐỂ GIỮ CHỮ ĐỌC RÕ NHƯNG VẪN SÁNG HÌNH */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f12]/80 via-[#0f0f12]/30 to-[#0f0f12]/20 pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.45)_0%,transparent_80%)] pointer-events-none" />

      {/* NỘI DUNG TRANG CHỦ */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 text-center px-6 max-w-4xl mx-auto flex flex-col items-center gap-6 cursor-default"
      >
        <h1 className="text-4xl sm:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#e1c16e] via-amber-200 to-[#c09641] font-serif tracking-wider drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
          APII LOSTWORD LIBRARY
        </h1>

        <p className="text-gray-100 text-sm sm:text-lg max-w-2xl font-normal leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          Hệ thống tra cứu cơ sở dữ liệu chi tiết Nhân Vật, Kỹ Năng, Spell Card và bộ sưu tập Story Card Touhou LostWord đầy đủ nhất.
        </p>
      </div>

      {/* 🖼️ KHUNG XEM HÌNH NỀN KÍCH THƯỚC LỚN KHI ẤN VÀO */}
      {isLightboxOpen && activeImageUrl && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 sm:p-8 cursor-zoom-out animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full flex flex-col items-center gap-3 cursor-default"
          >
            <img
              src={activeImageUrl}
              alt="Story Card Full View"
              className="w-full max-h-[82vh] object-contain rounded-xl border border-[#594B38] shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="bg-[#1C1A17] hover:bg-[#2A251F] text-[#E6C78A] border border-[#594B38] px-4 py-1.5 rounded-lg text-xs font-serif tracking-wider uppercase transition-colors"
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