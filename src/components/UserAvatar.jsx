import React from 'react';

export function getUserInitials(name = '') {
  const cleaned = String(name || '')
    .replace(/^Dr\.\s+|^CA\s+/i, '')
    .trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Reads an image File into a crisp base64 Data URL.
 * Automatically downscales oversized photos (> 512px) so uploads are fast,
 * lightweight in SQLite, and propagate immediately across the UI.
 */
export function readProfileImageFile(file, maxDimension = 512) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected.'));
      return;
    }
    if (!String(file.type || '').startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawDataUrl = reader.result;
      if (typeof rawDataUrl !== 'string') {
        reject(new Error('Invalid image data.'));
        return;
      }

      // If image is already small (< 220 KB), keep original fidelity directly
      if (file.size <= 220 * 1024 || typeof document === 'undefined') {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            const scale = Math.min(maxDimension / width, maxDimension / height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.86);
          resolve(compressed && compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function UserAvatar({
  src,
  name = '',
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
  fallbackClassName = 'bg-[#0F3460] text-white',
  imgClassName = '',
  borderClass = 'border border-slate-200/80'
}) {
  const [imgFailed, setImgFailed] = React.useState(false);

  // Reset error flag whenever the photo URL/data changes so a fresh upload renders immediately
  React.useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const hasValidPhoto = Boolean(src && String(src).trim().length > 0 && !imgFailed);

  if (hasValidPhoto) {
    return (
      <img
        key={src.slice(0, 64) + '_' + src.length}
        src={src}
        alt={name || 'User avatar'}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${borderClass} ${imgClassName}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full font-bold ${textClass} flex items-center justify-center shrink-0 select-none ${fallbackClassName}`}
    >
      {getUserInitials(name)}
    </span>
  );
}

export default UserAvatar;
