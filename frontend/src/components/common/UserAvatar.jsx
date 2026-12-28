import React, { useState, useEffect } from 'react';
import { sanitizeImageUrl } from '../../utils/authSessionHelpers';

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UserAvatar = ({
  src,
  name = '',
  alt,
  className = 'w-9 h-9 rounded-full',
  fallbackClassName = 'bg-maroon-100 text-maroon-800 text-xs font-bold',
}) => {
  const safeSrc = sanitizeImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`${className} ${fallbackClassName} flex items-center justify-center select-none shrink-0`}
        aria-label={alt || name || 'User avatar'}
        title={name || alt || 'User'}
      >
        {getInitials(name || alt)}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt || name || 'User avatar'}
      onError={() => setFailed(true)}
      className={`${className} object-cover shrink-0`}
    />
  );
};
