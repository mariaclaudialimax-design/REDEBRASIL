import React from 'react';
import useSWR from 'swr';
import { Banner } from '@/src/types';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar banners');
  return await res.json();
};

interface BannerRendererProps {
  position: 'home_top' | 'hero_feature' | 'feed_inline' | 'sidebar' | 'mobile_bottom' | 'mobile_hero_bottom';
  className?: string;
  index?: number;
}

export const BannerRenderer = React.memo(function BannerRenderer({ position, className = '', index = 0 }: BannerRendererProps) {
  const { data: allBanners } = useSWR<Banner[]>('/api/banners', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  });

  if (!allBanners || allBanners.length === 0) return null;

  const positionBanners = allBanners.filter((b) => b.position === position);
  if (positionBanners.length === 0) return null;

  const banner = position === 'feed_inline'
    ? positionBanners[index % positionBanners.length]
    : positionBanners[0];

  if (!banner) return null;
  const prioritize = position === 'hero_feature' || (position === 'home_top' && index === 0);
  const loadingMode: 'eager' | 'lazy' = prioritize ? 'eager' : 'lazy';
  const fetchPriority: 'high' | 'low' = prioritize ? 'high' : 'low';
  const imageSizes =
    position === 'hero_feature'
      ? '(max-width: 768px) 100vw, 760px'
      : position === 'home_top'
        ? '(max-width: 768px) 100vw, 1200px'
        : '(max-width: 768px) 100vw, 420px';

  const content = (
    <div className={`relative w-full overflow-hidden group ${className}`}>
      {banner.image_mobile_url ? (
        <picture>
          <source media="(max-width: 768px)" srcSet={banner.image_mobile_url} />
          <img
            src={banner.image_url}
            alt={banner.title}
            className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-105"
            loading={loadingMode}
            decoding="async"
            fetchPriority={fetchPriority}
            sizes={imageSizes}
          />
        </picture>
      ) : (
        <img
          src={banner.image_url}
          alt={banner.title}
          className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-105"
          loading={loadingMode}
          decoding="async"
          fetchPriority={fetchPriority}
          sizes={imageSizes}
        />
      )}
    </div>
  );

  if (banner.target_url) {
    return (
      <a href={banner.target_url} target="_blank" rel="noopener noreferrer" className="block w-full">
        {content}
      </a>
    );
  }

  return content;
});
