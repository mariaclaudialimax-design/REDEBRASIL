import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  const [direction, setDirection] = useState(0);

  const { data: allBanners } = useSWR<Banner[]>('/api/banners', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  });

  const banners = allBanners?.filter((b) => b.position === 'home_top') || [];

  const handleNext = useCallback(() => {
    if (banners.length <= 1) return;
    setDirection(1);
    setCurrent((prev) => (prev + 1) % banners.length);
  }, [banners.length]);

  const handlePrev = useCallback(() => {
    if (banners.length <= 1) return;
    setDirection(-1);
    setCurrent((prev) => (prev - 1 + banners.length) % banners.length);
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(handleNext, 5000);
    return () => clearInterval(timer);
  }, [handleNext, banners.length]);

  if (banners.length === 0) return null;
  const currentBanner = banners[current];

  const variants = {
    enter: (currentDirection: number) => ({
      x: currentDirection > 0 ? '100%' : '-100%',
      opacity: 0,
      scale: 1.05,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      scale: 1,
      transition: {
        x: { type: 'spring', stiffness: 300, damping: 30 },
        opacity: { duration: 0.5 },
      },
    },
    exit: (currentDirection: number) => ({
      zIndex: 0,
      x: currentDirection < 0 ? '100%' : '-100%',
      opacity: 0,
      scale: 0.95,
      transition: {
        x: { type: 'spring', stiffness: 300, damping: 30 },
        opacity: { duration: 0.5 },
      },
    }),
  };

  return (
    <div className="relative h-[100px] w-full overflow-hidden rounded-[1.5rem] lg:h-[163px] lg:rounded-[2rem] group">
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={currentBanner.id}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          className="absolute inset-0 h-full w-full"
        >
          <a
            href={currentBanner.target_url || '#'}
            target={currentBanner.target_url ? '_blank' : '_self'}
            rel="noopener noreferrer"
            className="block h-full w-full"
          >
            <picture>
              {currentBanner.image_mobile_url && (
                <source media="(max-width: 768px)" srcSet={currentBanner.image_mobile_url} />
              )}
              <img
                src={currentBanner.image_url}
                alt={currentBanner.title}
                className="h-full w-full object-cover object-center"
                loading={current === 0 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={current === 0 ? 'high' : 'low'}
              />
            </picture>
          </a>
        </motion.div>
      </AnimatePresence>

      {banners.length > 1 && (
        <>
          <button
            onClick={handlePrev}
            className="absolute left-4 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-primary-dark opacity-0 shadow-xl transition-all duration-300 group-hover:opacity-100 hover:bg-primary hover:text-white lg:h-10 lg:w-10"
          >
            <ChevronLeft size={20} strokeWidth={3} />
          </button>

          <button
            onClick={handleNext}
            className="absolute right-4 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-primary-dark opacity-0 shadow-xl transition-all duration-300 group-hover:opacity-100 hover:bg-primary hover:text-white lg:h-10 lg:w-10"
          >
            <ChevronRight size={20} strokeWidth={3} />
          </button>
        </>
      )}

      {banners.length > 1 && (
        <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-black/10 px-3 py-1.5 opacity-0 backdrop-blur-md transition-all duration-300 group-hover:opacity-100">
          {banners.map((_, i) => (
            <button
              key={i}
              onClick={() => {
                setDirection(i > current ? 1 : -1);
                setCurrent(i);
              }}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                current === i ? 'w-6 bg-primary shadow-sm shadow-primary/50' : 'w-1.5 bg-white/40 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
