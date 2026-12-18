import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

const Navbar = () => {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Danh sách các trang trên menu
  const navItems = [
    { path: '/', label: 'Home' },
    { path: '/characters', label: 'Characters' },
    { path: '/storycards', label: 'Story Cards' },
    { path: '/features', label: 'Features' },
  ];

  // Tự động đóng menu mobile mỗi khi chuyển trang
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  const currentItem = navItems.find((item) => item.path === location.pathname);

  return (
    // Thanh điều hướng: Nền màu vàng nhạt, dính chặt lên cùng (sticky)
    <nav className="bg-[#fcf4dc] border-b-[3px] border-[#c09641] shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        {/* DESKTOP & TABLET (md trở lên): Giữ nguyên thanh ngang căn giữa */}
        <div className="hidden md:flex justify-center items-center py-2.5">
          <div className="flex items-center space-x-5 lg:space-x-6 text-[#c09641] font-serif font-bold text-[17px] lg:text-[18px] whitespace-nowrap">
            <span className="text-[#e2c784] select-none text-xl">❖</span>

            {navItems.map((item) => (
              <div key={item.path} className="flex items-center space-x-5 lg:space-x-6">
                <Link
                  to={item.path}
                  className={`hover:text-[#8a6822] transition-colors duration-200 ${
                    location.pathname === item.path
                      ? 'underline decoration-[3px] underline-offset-[6px] text-[#8a6822]'
                      : ''
                  }`}
                >
                  {item.label}
                </Link>

                <span className="text-[#e2c784] select-none text-xl">❖</span>
              </div>
            ))}
          </div>
        </div>

        {/* MOBILE (nhỏ hơn md): Thanh gọn + Nút mở menu dropdown */}
        <div className="flex md:hidden items-center justify-between py-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 text-[#8a6822] font-serif font-bold text-base tracking-wide"
          >
            <span className="text-[#c09641] text-lg">❖</span>
            <span>{currentItem?.label || 'LostWord Library'}</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={isMobileMenuOpen}
            className="p-2 rounded-lg border border-[#c09641]/60 bg-[#f6e8c0] text-[#8a6822] active:scale-95 transition-transform"
          >
            {isMobileMenuOpen ? (
              // Icon X (Đóng)
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              // Icon Hamburger (Mở)
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* DANH SÁCH MENU XỔ XUỐNG TRÊN MOBILE */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-[#c09641]/40 bg-[#fcf4dc] px-4 py-2 shadow-inner">
          <div className="flex flex-col divide-y divide-[#e2c784]/50">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center justify-between py-2.5 px-2 rounded-md font-serif font-bold text-[15px] transition-colors ${
                    isActive
                      ? 'text-[#8a6822] bg-[#f4e4b5]'
                      : 'text-[#c09641] hover:text-[#8a6822] hover:bg-[#f8eed0]'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-[#c09641]">❖</span>}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;