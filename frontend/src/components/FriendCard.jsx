import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  getCharacterImageUrl,
  getRoleIconUrl,
  getRebirthIconUrl,
  applyCloudinaryTransform,
} from '../utils/imageUtils';
import { buildFriendDetailPath } from '../utils/friendSlug';


const REBIRTH_ICON_URL = getRebirthIconUrl();
// c_limit giữ nguyên tỷ lệ gốc (không cắt nhầm đầu nhân vật), w_480 đủ nét trên màn hình Retina
const CARD_IMG_TRANSFORM = 'c_limit,w_480,q_auto:good,f_auto';

const FriendCard = ({ friend, eager = false }) => {
  if (!friend) return null;

  const baseImageUrl =
    friend.display_image_url || getCharacterImageUrl(friend.universe, friend.image_url);
  const finalImageUrl = applyCloudinaryTransform(baseImageUrl, CARD_IMG_TRANSFORM);

  const roleIconUrl = getRoleIconUrl(friend.role);
  const universeText = friend.universe ? String(friend.universe).replace(/\s+/g, '') : 'B3';
  const detailPath = buildFriendDetailPath(friend);
  const isRebirth = Number(friend.is_rebirth) === 1 || friend.is_rebirth === true;

  return (
    <Link
      to={detailPath}
      state={{ initialRebirth: isRebirth }}
      className={`rounded-xl overflow-hidden border-2 transition-colors duration-150 relative flex flex-col bg-[#1a1a20] group block cursor-pointer ${
        isRebirth
          ? 'border-[#7A548C]/85 hover:border-[#E6C78A]'
          : 'border-gray-700 hover:border-blue-400'
      }`}
    >
      <div className="aspect-[3/4] relative overflow-hidden bg-gray-800 flex-grow">
        <img
          src={finalImageUrl}
          alt={friend.name || 'Character'}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover object-top block group-hover:scale-105 transition-transform duration-200 ease-out [backface-visibility:hidden]"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = 'https://via.placeholder.com/300x400?text=Error';
          }}
        />

        {/* Icon Role góc trái trên */}
        {roleIconUrl && (
          <div className="absolute top-1.5 left-1.5 w-8 h-8 sm:w-9 sm:h-9 z-10 bg-black/70 rounded-full p-1 border border-gray-500/60 flex items-center justify-center pointer-events-none">
            <img
              src={roleIconUrl}
              alt={friend.role || 'Role'}
              title={friend.role}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className="w-full h-full object-contain"
              onError={(e) => {
                e.target.onerror = null;
                e.target.style.display = 'none';
              }}
            />
          </div>
        )}

        {/* Icon Rebirth góc phải trên */}
        {isRebirth && (
          <div
            title="Fantasy Rebirth"
            className="absolute top-1.5 right-1.5 w-8 h-8 sm:w-9 sm:h-9 z-10 bg-[#1B1324]/80 rounded-full p-1 border border-[#C8A464]/80 shadow-[0_2px_8px_rgba(0,0,0,0.85)] flex items-center justify-center pointer-events-none"
          >
            <img
              src={REBIRTH_ICON_URL}
              alt="Fantasy Rebirth"
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className="w-full h-full object-contain"
              onError={(e) => {
                e.target.onerror = null;
                e.target.style.display = 'none';
              }}
            />
          </div>
        )}
      </div>

      <div className="bg-slate-100 text-slate-800 text-center py-1 border-b border-gray-400 z-10 relative">
        <h3 className="text-xs sm:text-sm font-bold truncate font-serif tracking-wide px-1.5">
          {friend.name}
        </h3>
      </div>

      <div className="bg-[#151515] text-white text-center py-1 sm:py-1.5 z-10 relative">
        <h4 className="text-sm sm:text-lg font-bold font-serif tracking-widest">
          {universeText}
        </h4>
      </div>
    </Link>
  );
};

export default memo(FriendCard);