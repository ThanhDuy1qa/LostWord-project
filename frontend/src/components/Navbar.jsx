import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const Navbar = () => {
  const location = useLocation();
  const [openFeature, setOpenFeature] = useState(false);

  // Danh sách các trang trên menu
  const navItems = [
    { path: '/', label: 'Home' },
    { path: '/characters', label: 'Characters' },
    { path: '/storycards', label: 'Story Cards' },
    {
      path: '/features',
      label: 'Features',
      children: [
        { path: '/friend-search', label: 'Character Search' }, // <-- Thêm dòng này
        { path: '/damage-calculator', label: 'Damage Calculator' },
        { path: '/speed-calculator', label: 'Speed Calculator' },
      ],
    },
  ];

  const isActive = (item) => {
    if (location.pathname === item.path) return true;
    if (item.children) {
      return item.children.some((child) => location.pathname === child.path);
    }
    return false;
  };

  return (
    <nav className="bg-[#fcf4dc] border-b-[3px] border-[#c09641] shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex justify-center items-center py-2.5">
          <div className="flex items-center flex-wrap justify-center gap-x-3 sm:gap-x-6 gap-y-2 text-[#c09641] font-serif font-bold text-[15px] sm:text-[18px] whitespace-nowrap">
            {/* Ký tự thoi ở đầu */}
            <span className="text-[#e2c784] select-none text-xl">❖</span>

            {navItems.map((item) => (
              <div key={item.path} className="flex items-center space-x-3 sm:space-x-6">
                {item.children ? (
                  /* Mục Features có dropdown */
                  <div
                    className="relative"
                    onMouseEnter={() => setOpenFeature(true)}
                    onMouseLeave={() => setOpenFeature(false)}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFeature((prev) => !prev)}
                      className={`hover:text-[#8a6822] transition-colors duration-200 flex items-center gap-1 cursor-pointer ${
                        isActive(item)
                          ? 'underline decoration-[3px] underline-offset-[6px] text-[#8a6822]'
                          : ''
                      }`}
                    >
                      {item.label}
                      <span className="text-xs">▾</span>
                    </button>

                    {openFeature && (
                      <div className="absolute left-1/2 -translate-x-1/2 top-full pt-2 z-50">
                        <div className="bg-[#fcf4dc] border-2 border-[#c09641] rounded-md shadow-xl min-w-[200px] py-1">
                          {item.children.map((child) => (
                            <Link
                              key={child.path}
                              to={child.path}
                              onClick={() => setOpenFeature(false)}
                              className={`block px-4 py-2 text-[14px] sm:text-[15px] hover:bg-[#f2e4bd] hover:text-[#8a6822] transition-colors ${
                                location.pathname === child.path
                                  ? 'bg-[#f2e4bd] text-[#8a6822]'
                                  : 'text-[#c09641]'
                              }`}
                            >
                              {child.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    to={item.path}
                    className={`hover:text-[#8a6822] transition-colors duration-200 ${
                      isActive(item)
                        ? 'underline decoration-[3px] underline-offset-[6px] text-[#8a6822]'
                        : ''
                    }`}
                  >
                    {item.label}
                  </Link>
                )}

                {/* Ký tự phân cách hình thoi ❖ */}
                <span className="text-[#e2c784] select-none text-xl">❖</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;