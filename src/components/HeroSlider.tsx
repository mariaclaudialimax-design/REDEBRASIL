import React, { useState, useEffect, useCallback } from 'react';
import useSWR from 'swr';
import { Banner } from '@/src/types';
import { ChevronRight, ChevronLeft } from 'lucide-react';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar banners');
  return await res.json();
};

export function HeroSlider() {
  const [current, setCurrent] = useState(0);

  const { data: allBanners } = useSWR<Banner[]>('/api/banners', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  });

  const banners = allBanners?.filter((b) => b.position === 'home_top') || [];

  const handleNext = useCallback(() => {
    if (banners.length <= 1) return;
    setCurrent((prev) => (prev + 1) % banners.length);
  }, [banners.length]);

  const handlePrev = useCallback(() => {
    if (banners.length <= 1) return;
    setCurrent((prev) => (prev - 1 + banners.length) % banners.length);
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(handleNext, 5000);
    return () => clearInterval(timer);
  }, [handleNext, banners.length]);

  if (banners.length === 0) return null;
  const currentBanner = banners[current];

  return (
    <div className="relative h-[120px] w-full overflow-hidden rounded-lg lg:h-[180px] group border border-gray-100 bg-white shadow-sm">
      <div className="absolute inset-0 h-full w-full">
        {banners.map((banner, i) => (
          <div 
            key={banner.id}
            className={`absolute inset-0 transition-opacity duration-700 ${i === current ? 'opacity-100 z-10' : 'opacity-0 z-0'}`}
          >
            <a
              href={banner.target_url || '#'}
              target={banner.target_url ? '_blank' : '_self'}
              rel="noopener noreferrer"
              className="block h-full w-full"
            >
              <picture>
                {banner.image_mobile_url && (
                  <source media="(max-width: 768px)" srcSet={banner.image_mobile_url} />
                )}
                <img
                  src={banner.image_url}
                  alt={banner.title}
                  className="h-full w-full object-cover object-center"
                  loading={i === 0 ? 'eager' : 'lazy'}
                />
              </picture>
            </a>
          </div>
        ))}
      </div>

      {banners.length > 1 && (
        <>
          <button
            onClick={handlePrev}
            className="absolute left-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-md text-gray-800 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <ChevronLeft size={20} />
          </button>

          <button
            onClick={handleNext}
            className="absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-md text-gray-800 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}

      {banners.length > 1 && (
        <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 bg-black/10 px-2 py-1 rounded-full">
          {banners.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`h-1.5 w-1.5 rounded-full transition-all ${
                current === i ? 'bg-white w-4' : 'bg-white/50'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
