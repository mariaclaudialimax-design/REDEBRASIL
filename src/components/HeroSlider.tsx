import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import useSWR from 'swr';
import { Banner } from '@/src/types';
import { supabase } from '@/src/lib/supabase';
import { ChevronRight, ChevronLeft } from 'lucide-react';

const fetcher = async (url: string) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API down');
    return await res.json();
  } catch (err) {
    const { data } = await supabase
      .from('banners')
      .select('*')
      .eq('active', true)
      .order('position', { ascending: true })
      .order('order_index', { ascending: true });
    return data || [];
  }
};

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0); // 1 = right, -1 = left
  
  const { data: allBanners } = useSWR<Banner[]>('/api/banners', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000 
  });

  const banners = allBanners?.filter(b => b.position === 'home_top') || [];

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

  // Autoplay
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(handleNext, 5000);
    return () => clearInterval(timer);
  }, [handleNext, banners.length]);

  if (banners.length === 0) return null;

  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? '100%' : '-100%',
      opacity: 0,
      scale: 1.05
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      scale: 1,
      transition: {
        x: { type: "spring", stiffness: 300, damping: 30 },
        opacity: { duration: 0.5 }
      }
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? '100%' : '-100%',
      opacity: 0,
      scale: 0.95,
      transition: {
        x: { type: "spring", stiffness: 300, damping: 30 },
        opacity: { duration: 0.5 }
      }
    })
  };

  return (
    <div className="relative w-full group overflow-hidden rounded-[1.5rem] lg:rounded-[2rem] h-[100px] lg:h-[163px]">
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={banners[current].id}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          className="absolute inset-0 w-full h-full"
        >
          <a 
            href={banners[current].target_url || '#'} 
            target={banners[current].target_url ? "_blank" : "_self"}
            rel="noopener noreferrer"
            className="block w-full h-full"
          >
            <picture>
              {banners[current].image_mobile_url && (
                <source media="(max-width: 768px)" srcSet={banners[current].image_mobile_url} />
              )}
              <img 
                src={banners[current].image_url} 
                alt={banners[current].title} 
                className="w-full h-full object-cover object-center"
              />
            </picture>
          </a>
        </motion.div>
      </AnimatePresence>

      {/* Navigation Arrows */}
      {banners.length > 1 && (
        <>
          <button
            onClick={handlePrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-10 lg:h-10 flex items-center justify-center rounded-full bg-white/90 text-primary-dark shadow-xl opacity-0 group-hover:opacity-100 hover:bg-primary hover:text-white transition-all duration-300"
          >
            <ChevronLeft size={20} strokeWidth={3} />
          </button>
          
          <button
            onClick={handleNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-10 lg:h-10 flex items-center justify-center rounded-full bg-white/90 text-primary-dark shadow-xl opacity-0 group-hover:opacity-100 hover:bg-primary hover:text-white transition-all duration-300"
          >
            <ChevronRight size={20} strokeWidth={3} />
          </button>
        </>
      )}

      {/* Pagination Dots */}
      {banners.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/10 backdrop-blur-md border border-white/10 opacity-0 group-hover:opacity-100 transition-all duration-300">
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
