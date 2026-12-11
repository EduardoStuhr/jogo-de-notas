import type { AvatarId } from '../shared/types';

interface PlayerAvatarProps {
  avatar: AvatarId;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

export function PlayerAvatar({
  avatar,
  color,
  size = 'md',
  className = '',
}: PlayerAvatarProps) {
  return (
    <div
      className={`inline-flex items-center justify-center rounded-lg border-2 border-[#121212] shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{ backgroundColor: color, boxShadow: '2px 2px 0px #121212' }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        className="w-[72%] h-[72%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {avatar === 'star' && (
          <path
            d="M18 4L21.9 12.1L30.8 13.3L24.3 19.5L25.9 28.4L18 24.1L10.1 28.4L11.7 19.5L5.2 13.3L14.1 12.1L18 4Z"
            fill="#FFFDF7"
            stroke="#121212"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {avatar === 'bolt' && (
          <path
            d="M20.5 4L8 20H17.5L15.5 32L28 16H18.5L20.5 4Z"
            fill="#FACC15"
            stroke="#121212"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {avatar === 'smile' && (
          <>
            <circle cx="18" cy="18" r="12" fill="#FFFDF7" stroke="#121212" strokeWidth="2.4" />
            <circle cx="13.5" cy="15" r="2" fill="#121212" />
            <circle cx="22.5" cy="15" r="2" fill="#121212" />
            <path
              d="M12.5 21.5C14.2 24.2 21.8 24.2 23.5 21.5"
              stroke="#121212"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </>
        )}
        {avatar === 'glasses' && (
          <>
            <rect x="4.5" y="12" width="11.5" height="9.5" rx="2.5" fill="#FFFDF7" stroke="#121212" strokeWidth="2.4" />
            <rect x="20" y="12" width="11.5" height="9.5" rx="2.5" fill="#FFFDF7" stroke="#121212" strokeWidth="2.4" />
            <path d="M16 16H20" stroke="#121212" strokeWidth="2.4" />
            <circle cx="10.2" cy="16.7" r="1.8" fill="#121212" />
            <circle cx="25.7" cy="16.7" r="1.8" fill="#121212" />
          </>
        )}
        {avatar === 'crown' && (
          <path
            d="M6 26L4.5 11L12.5 17L18 8L23.5 17L31.5 11L30 26H6Z"
            fill="#FACC15"
            stroke="#121212"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {avatar === 'vinyl' && (
          <>
            <circle cx="18" cy="18" r="12.5" fill="#121212" stroke="#FFFDF7" strokeWidth="2" />
            <circle cx="18" cy="18" r="5.5" fill="#FACC15" stroke="#121212" strokeWidth="2" />
            <circle cx="18" cy="18" r="1.7" fill="#121212" />
          </>
        )}
        {avatar === 'cat' && (
          <>
            <path
              d="M8 14L9 6L15 11H21L27 6L28 14C29.5 16 30 18.5 29 22C27.5 26.5 23.2 29 18 29C12.8 29 8.5 26.5 7 22C6 18.5 6.5 16 8 14Z"
              fill="#FFFDF7"
              stroke="#121212"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="14" cy="18" r="1.8" fill="#121212" />
            <circle cx="22" cy="18" r="1.8" fill="#121212" />
            <path d="M16.5 22L18 23.5L19.5 22" stroke="#121212" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {avatar === 'robot' && (
          <>
            <path d="M18 5V10" stroke="#121212" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="18" cy="5" r="2" fill="#FACC15" stroke="#121212" strokeWidth="1.8" />
            <rect x="7" y="10" width="22" height="19" rx="3.5" fill="#FFFDF7" stroke="#121212" strokeWidth="2.4" />
            <rect x="11.5" y="15" width="4" height="4" rx="1" fill="#121212" />
            <rect x="20.5" y="15" width="4" height="4" rx="1" fill="#121212" />
            <path d="M12.5 24H23.5" stroke="#121212" strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
}
