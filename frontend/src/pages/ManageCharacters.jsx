import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFriendDisplayUrl, getRoleIconUrl, getRebirthIconUrl } from '../utils/imageUtils';
import { useManageCharacters } from '../hooks/useManageCharacters';
import FriendSelectInput from '../components/FriendSelectInput';

const REBIRTH_ICON_URL = getRebirthIconUrl();

const formatCleanMessage = (msg = '') => {
  return String(msg).replace(/^[^\w\s]+\s*/, '').trim();
};

const isCharacterRebirth = (char) => {
  if (!char) return false;
  return (
    Number(char.is_rebirth) === 1 ||
    char.is_rebirth === true ||
    /\(rebirth\)|\brebirth\b/i.test(String(char.name || ''))
  );
};

const CharacterRow = memo(({ char, onDelete, onOrderChange, onOrderBlur }) => {
  const isMissingImg = !char.image_url || char.image_url.trim() === '';
  const isMissingDetails = !char.has_details;
  const isRebirth = isCharacterRebirth(char);

  return (
    <tr className="hover:bg-[#1C1A17] transition-colors [content-visibility:auto]">
      <td className="p-3.5 text-center text-[#9E917A] font-sans tabular-nums text-xs">
        #{char.friend_id}
      </td>

      <td className="p-3.5 text-center">
        <div className="relative w-12 h-12 mx-auto">
          <div className="w-full h-full bg-[#0D0C0B] rounded-lg overflow-hidden border border-[#453C31]">
            <img
              src={getFriendDisplayUrl(char.image_url, char.universe, char.name)}
              alt={char.name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = 'https://via.placeholder.com/48?text=Err';
              }}
            />
          </div>

          {isRebirth && (
            <img
              src={REBIRTH_ICON_URL}
              alt="Rebirth"
              title="Rebirth Version"
              className="w-5 h-5 object-contain absolute -bottom-1.5 -right-1.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] pointer-events-none"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
        </div>
      </td>

      <td className="p-3.5 font-serif font-semibold text-[#EDE6D6]">
        <div className="flex items-center gap-2">
          <span>{char.name}</span>
          {isRebirth && (
            <span
              title="Rebirth Version"
              className="inline-flex items-center gap-1 bg-[#221926] text-[#E6C78A] border border-[#593D63] text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded shrink-0"
            >
              <img
                src={REBIRTH_ICON_URL}
                alt="Rebirth"
                className="w-3.5 h-3.5 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              Rebirth
            </span>
          )}
        </div>
      </td>

      <td className="p-3.5 text-[#C8A464] font-sans font-semibold tracking-wide text-sm">
        {char.universe || <span className="text-[#D4756A] italic font-normal">N/A</span>}
      </td>

      <td className="p-3.5">
        <div className="flex items-center gap-2">
          {char.role && (
            <img
              src={getRoleIconUrl(char.role)}
              alt={char.role}
              className="w-6 h-6 object-contain shrink-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <span className="text-sm text-[#DFD5C0]">{char.role || 'N/A'}</span>
        </div>
      </td>

      <td className="p-3.5 text-xs">
        {isMissingImg ? (
          <span className="bg-[#291716] text-[#D4756A] border border-[#592E2B] px-2.5 py-1 rounded font-medium inline-block">
            Missing Image
          </span>
        ) : isMissingDetails ? (
          <span className="bg-[#261E14] text-[#D4AF6A] border border-[#5C492E] px-2.5 py-1 rounded font-medium inline-block">
            Missing Details
          </span>
        ) : (
          <span className="bg-[#16241B] text-[#78B88C] border border-[#2C4A36] px-2.5 py-1 rounded font-medium inline-block">
            Complete
          </span>
        )}
      </td>

      <td className="p-3.5 text-center">
        <input
          type="number"
          value={char.sort_order ?? 999}
          onChange={(e) => onOrderChange(char.friend_id, parseInt(e.target.value, 10))}
          onBlur={(e) => onOrderBlur(char.friend_id, parseInt(e.target.value, 10))}
          className="w-16 bg-[#0D0C0B] border border-[#453C31] focus:border-[#C8A464] text-center rounded p-1.5 outline-none text-[#E6C78A] font-sans tabular-nums text-xs transition-colors"
        />
      </td>

      <td className="p-3.5 text-center">
        <div className="flex justify-center gap-1.5">
          <Link
            to={`/edit-character/${char.friend_id}`}
            className="bg-[#211E1A] hover:bg-[#2E2923] text-[#DFD5C0] border border-[#453C31] px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap"
            title="Edit Basic Information"
          >
            Edit Info
          </Link>

          <Link
            to={`/edit-friend-detail/${char.friend_id}`}
            className="bg-[#292217] hover:bg-[#382E1F] text-[#E6C78A] border border-[#6E5836] px-2.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap"
            title="Edit Stats, Skills, and Spell Cards"
          >
            Edit Details
          </Link>

          <button
            type="button"
            onClick={() => onDelete(char.friend_id, char.name)}
            className="bg-[#291716] hover:bg-[#3B201E] text-[#D4756A] border border-[#592E2B] px-2.5 py-1.5 rounded text-xs font-medium transition-colors"
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
});

const ManageCharacters = () => {
  const {
    searchTerm,
    setSearchTerm,
    filterStatus,
    setFilterStatus,
    missingRebirthFilter,
    setMissingRebirthFilter,
    loading,
    message,
    filteredCharacters,
    missingInDbCharacters = [],
    handleDelete,
    handleOrderChangeLocal,
    handleOrderBlur,
  } = useManageCharacters();

  const [showMissingList, setShowMissingList] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Loading characters...
      </div>
    );
  }

  const isSuccessMsg =
    message.includes('✅') ||
    message.toLowerCase().includes('success') ||
    message.toLowerCase().includes('thành công');

  return (
    <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-5 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#2E2821]">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#E6C78A] font-serif tracking-wide">
              Character Management
            </h2>
            <p className="text-xs text-[#9E917A] font-sans tabular-nums mt-1">
              Total: {filteredCharacters.length} characters
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowMissingList((prev) => !prev)}
              className="bg-[#261E14] hover:bg-[#33281B] text-[#E6C78A] border border-[#6E5836] py-2 px-3.5 rounded-lg text-xs font-semibold transition-colors"
            >
              Thiếu trong DB: {missingInDbCharacters.length}
            </button>

            <Link
              to="/admin"
              className="bg-[#1C1A17] hover:bg-[#26221D] border border-[#453C31] text-[#DFD5C0] py-2 px-4 rounded-lg text-sm font-medium transition-colors"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>

        {/* Danh sách nhân vật có trong JSON nhưng chưa có trong DB */}
        {showMissingList && (
          <div className="bg-[#141210] border border-[#5C492E] rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-serif font-bold text-[#E6C78A]">
                Nhân vật có trong JSON nhưng chưa có trong Database ({missingInDbCharacters.length})
              </h3>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-[#0D0C0B] p-0.5 border border-[#332C24]">
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'NORMAL', label: 'Không Rebirth' },
                    { id: 'REBIRTH', label: 'Chỉ Rebirth' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMissingRebirthFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        missingRebirthFilter === tab.id
                          ? 'bg-[#292217] text-[#E6C78A] border border-[#6E5836]'
                          : 'text-[#9E917A] hover:text-[#EDE6D6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowMissingList(false)}
                  className="text-xs text-[#9E917A] hover:text-[#EDE6D6] ml-2"
                >
                  Đóng
                </button>
              </div>
            </div>

            {missingInDbCharacters.length > 0 ? (
              <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto">
                {missingInDbCharacters.map((item) => (
                  <span
                    key={item.key}
                    className={`inline-flex items-center gap-1.5 border rounded-md px-2.5 py-1 text-xs ${
                      item.isRebirth
                        ? 'bg-[#211824] border-[#4A3252]'
                        : 'bg-[#1C1A17] border-[#332C24]'
                    }`}
                  >
                    {item.isRebirth && (
                      <img
                        src={REBIRTH_ICON_URL}
                        alt="Rebirth"
                        className="w-4 h-4 object-contain shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                    <strong className="text-[#C8A464]">[{item.universe}]</strong>
                    <span className="text-[#EDE6D6]">{item.name}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#9E917A] italic">
                Không có nhân vật nào thiếu trong mục này.
              </p>
            )}
          </div>
        )}

        {/* Status Notification */}
        {message && (
          <div
            className={`p-3 rounded-lg text-center text-sm font-medium border ${
              isSuccessMsg
                ? 'bg-[#16241B] text-[#78B88C] border-[#2C4A36]'
                : 'bg-[#291716] text-[#D4756A] border-[#592E2B]'
            }`}
          >
            {formatCleanMessage(message)}
          </div>
        )}

        {/* Search, Filter & Add Bar */}
        <div className="flex flex-col sm:flex-row gap-3 bg-[#141210] p-4 rounded-xl border border-[#3B332A] shadow-lg">
          <input
  type="text"
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  placeholder="Search by Name or Universe (e.g., B3 Toyohime)..."
  className="flex-grow bg-[#1C1A17] border border-[#453C31] focus:border-[#C8A464] text-[#EDE6D6] placeholder-[#7D7260] text-sm rounded-lg px-3.5 py-2 outline-none transition-colors"
/>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-[#1C1A17] border border-[#453C31] focus:border-[#C8A464] text-[#DFD5C0] text-sm font-medium rounded-lg px-3.5 py-2 outline-none cursor-pointer"
          >
            <option value="ALL">All Characters</option>
            <option value="NO_DETAILS">Missing Details (Stats/Skills)</option>
            <option value="MISSING_IMAGE">Missing Image</option>
            <option value="INCOMPLETE">Incomplete Data</option>
          </select>

          <Link
            to="/add-character"
            className="bg-[#C8A464] hover:bg-[#D9B675] text-[#0D0C0B] font-serif font-bold text-sm py-2 px-5 rounded-lg transition-colors whitespace-nowrap text-center flex items-center justify-center"
          >
            Add Character
          </Link>
        </div>

        {/* Management Table */}
        <div className="bg-[#141210] rounded-xl border border-[#3B332A] overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#1C1A17] border-b border-[#332C24] text-[#B5A58A] font-serif uppercase tracking-wider text-xs">
                  <th className="p-3.5 w-16 text-center">ID</th>
                  <th className="p-3.5 w-24 text-center">Avatar</th>
                  <th className="p-3.5">Character Name</th>
                  <th className="p-3.5 w-28">Universe</th>
                  <th className="p-3.5 w-32">Role</th>
                  <th className="p-3.5 w-36">Status</th>
                  <th className="p-3.5 w-24 text-center">Order</th>
                  <th className="p-3.5 w-56 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B251E]">
                {filteredCharacters.length > 0 ? (
                  filteredCharacters.map((char) => (
                    <CharacterRow
                      key={char.friend_id}
                      char={char}
                      onDelete={handleDelete}
                      onOrderChange={handleOrderChangeLocal}
                      onOrderBlur={handleOrderBlur}
                    />
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" className="p-8 text-center text-[#9E917A] font-serif text-sm">
                      No characters found matching the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
};

export default ManageCharacters;