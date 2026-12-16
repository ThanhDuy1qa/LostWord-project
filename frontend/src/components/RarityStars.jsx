import React, { useId } from 'react';

const RarityStars = ({ rarity = 0, size = 'sm' }) => {
  const count = Number(rarity) || 0;
  const uid = useId().replace(/:/g, '');

  if (count <= 0) return null;

  const sizeClass =
    size === 'lg'
      ? 'w-5 h-5'
      : size === 'md'
      ? 'w-4 h-4'
      : 'w-3.5 h-3.5';

  // 🌟 Card 5 sao: Dùng SVG ngôi sao cầu vồng Pastel viền đậm giống trong game
  if (count === 5) {
    const fillGradId = `prism-fill-${uid}`;
    const strokeGradId = `prism-stroke-${uid}`;

    return (
      <div
        className="inline-flex items-center gap-0.5 shrink-0"
        title="5★ Story Card"
        aria-label="5 Stars"
      >
        <svg width="0" height="0" className="absolute pointer-events-none">
          <defs>
            {/* Gradient lòng ngôi sao (Pastel Rainbow) */}
            <linearGradient id={fillGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9CECFB" />
              <stop offset="28%" stopColor="#B8F7C8" />
              <stop offset="52%" stopColor="#FFF6A9" />
              <stop offset="76%" stopColor="#FFB8D1" />
              <stop offset="100%" stopColor="#D7B4FF" />
            </linearGradient>

            {/* Gradient viền ngôi sao (Vivid Rainbow Border) */}
            <linearGradient id={strokeGradId} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#38B26E" />
              <stop offset="30%" stopColor="#3B82F6" />
              <stop offset="55%" stopColor="#7E22CE" />
              <stop offset="80%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>
        </svg>

        {Array.from({ length: 5 }).map((_, idx) => (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            className={`${sizeClass} drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]`}
          >
            <path
              d="M12 2.2l2.95 6.02 6.64.96-4.8 4.68 1.13 6.61L12 17.35l-5.92 3.12 1.13-6.61-4.8-4.68 6.64-.96L12 2.2z"
              fill={`url(#${fillGradId})`}
              stroke={`url(#${strokeGradId})`}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        ))}
      </div>
    );
  }

  // Các cấp sao thường: 4★ màu vàng (#C99E4E), từ 3★ trở xuống màu trắng xám (#B8B4AC)
  const textSize =
    size === 'lg'
      ? 'text-base'
      : size === 'md'
      ? 'text-sm'
      : 'text-xs';

  const starColorClass =
    count === 4 ? 'text-[#C99E4E]' : 'text-[#B8B4AC]';

  return (
    <span
      className={`${starColorClass} ${textSize} tracking-widest shrink-0`}
      title={`${count}★ Story Card`}
    >
      {'★'.repeat(count)}
    </span>
  );
};

export default RarityStars;