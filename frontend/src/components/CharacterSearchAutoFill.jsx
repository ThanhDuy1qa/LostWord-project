import React, { useState, useMemo, useRef, useEffect, useDeferredValue } from 'react';

// 🌟 Nạp các file JSON nhân vật từ thư mục data (Chạy 1 lần duy nhất)
const jsonModules = import.meta.glob('/src/data/data_characters/*.json', { eager: true });

const characterList = Object.entries(jsonModules).map(([path, module]) => {
  const data = module.default || module;

  // Tách thông tin từ tên file (VD: B3_Watatsuki_no_Toyohime_rebirth.json)
  const fileName = path.split('/').pop().replace(/\.json$/i, '');
  const parts = fileName.split('_');

  const fallbackCode = parts[0] || 'N/A';
  let nameParts = parts.slice(1);
  let isRebirth = false;

  if (nameParts.length > 0 && nameParts[nameParts.length - 1].toLowerCase() === 'rebirth') {
    isRebirth = true;
    nameParts.pop();
  }

  let fullParsedName = nameParts.join(' ');
  if (!fullParsedName) fullParsedName = fileName;
  if (isRebirth) fullParsedName += ' (Rebirth)';

  const displayCode = data.code || data.universe || data.character_code || fallbackCode;
  const displayName = data.name || data.character_name || data.chara_name || fullParsedName;

  // 🌟 GỘP TẤT CẢ THÔNG TIN TÌM KIẾM (Code + Vũ trụ + Tên) thành 1 chuỗi để tra cứu
  const _searchKey = `${displayCode} ${data.universe || ''} ${displayName}`.toLowerCase();

  return {
    ...data,
    _filePath: path,
    displayCode,
    displayName,
    _searchKey,
  };
});

const CharacterSearchAutoFill = ({ onSelectCharacter }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Trì hoãn từ khóa tìm kiếm giúp thao tác gõ mượt mà (React 18+)
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // CLICK OUTSIDE: Tự động ẩn khung gợi ý khi nhấp chuột ra ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // 🌟 THAY ĐỔI CHÍNH: Lọc theo dạng tách từ khóa linh hoạt bằng dấu khoảng trắng
  const filteredCharacters = useMemo(() => {
    const term = deferredSearchTerm.trim().toLowerCase();
    if (!term) return characterList.slice(0, 15);

    // Tách chuỗi tìm kiếm thành danh sách các từ rời rạc
    // Ví dụ: "B3 Toyohime" -> ["b3", "toyohime"]
    const searchWords = term.split(/\s+/).filter(Boolean);

    const results = [];
    for (let i = 0; i < characterList.length; i++) {
      const charKey = characterList[i]._searchKey;
      
      // Kiểm tra xem TẤT CẢ các từ trong ô nhập có xuất hiện trong thông tin nhân vật không
      const isMatch = searchWords.every((word) => charKey.includes(word));

      if (isMatch) {
        results.push(characterList[i]);
        if (results.length >= 20) break; // Giới hạn tối đa 20 kết quả
      }
    }
    return results;
  }, [deferredSearchTerm]);

  const handleSelect = (selectedChar) => {
    setSearchTerm(`[${selectedChar.displayCode}] ${selectedChar.displayName}`);
    setIsOpen(false);

    if (onSelectCharacter) {
      onSelectCharacter(selectedChar);
    }
  };

  const handleClear = () => {
    setSearchTerm('');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative bg-[#1d1d24] p-4 rounded-lg border border-gray-700 mb-6 z-30">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-md font-bold text-cyan-400">
          🔍 Tìm kiếm & Tự động điền dữ liệu (JSON Local)
        </h3>
        <span className="text-xs text-gray-400 bg-gray-800 px-2 py-1 rounded border border-gray-700">
          Đã nạp: {characterList.length} nhân vật
        </span>
      </div>

      <div className="relative">
        <input
          type="text"
          placeholder="Nhập Code hoặc Tên nhân vật (VD: B3 Toyohime, A6 Reimu...)"
          value={searchTerm}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setIsOpen(true);
          }}
          className="w-full bg-[#0f0f12] border border-gray-600 rounded p-2.5 pr-8 text-white text-sm focus:border-cyan-500 outline-none"
        />

        {/* Nút xóa nhanh */}
        {searchTerm && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white text-sm"
          >
            ✕
          </button>
        )}

        {/* Danh sách gợi ý */}
        {isOpen && (
          <ul className="absolute z-50 left-0 right-0 mt-2 bg-[#18181c] border border-cyan-600 rounded-lg shadow-2xl max-h-60 overflow-y-auto divide-y divide-gray-800">
            {filteredCharacters.length > 0 ? (
              filteredCharacters.map((item) => (
                <li
                  key={item._filePath}
                  onClick={() => handleSelect(item)}
                  className="p-3 hover:bg-[#252530] cursor-pointer flex items-center justify-between text-sm transition-colors"
                >
                  <div>
                    <p className="font-bold text-amber-300">{item.displayName}</p>
                    <p className="text-xs text-gray-400">
                      Code/Universe: <span className="text-cyan-400 font-semibold">{item.displayCode}</span>
                    </p>
                  </div>
                  <span className="text-xs bg-cyan-950 text-cyan-300 px-2.5 py-1 rounded border border-cyan-700 font-semibold">
                    Điền dữ liệu
                  </span>
                </li>
              ))
            ) : (
              <li className="p-3 text-xs text-gray-400 text-center">
                Không tìm thấy nhân vật phù hợp.
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
};

export default CharacterSearchAutoFill;