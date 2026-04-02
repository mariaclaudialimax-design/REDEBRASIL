import React from 'react';
import useSWR from 'swr';
import { Banner } from '@/src/types';
import { supabase } from '@/src/lib/supabase';

const fetcher = async (url: string) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API not available locally');
    return await res.json();
  } catch (err) {
    // Fallback poderoso para ambiente de desenvolvimento local (Vite puro)
    console.log('⚡ Fallback Local ativado para Banners');
    const { data } = await supabase
      .from('banners')
      .select('*')
      .eq('active', true)
      .order('position', { ascending: true })
      .order('order_index', { ascending: true });
    return data || [];
  }
};

interface BannerRendererProps {
  position: 'home_top' | 'feed_inline' | 'sidebar' | 'mobile_bottom';
  className?: string;
  // Para feed_inline, podemos querer pegar um banner específico do array
  index?: number; 
}

export const BannerRenderer = React.memo(function BannerRenderer({ position, className = '', index = 0 }: BannerRendererProps) {
  // SWR puxa os banners cacheados no Edge
  const { data: allBanners } = useSWR<Banner[]>('/api/banners', fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 5000
  });

  if (!allBanners || allBanners.length === 0) return null;

  const positionBanners = allBanners.filter(b => b.position === position);
  if (positionBanners.length === 0) return null;

  // Para posições únicas ou carrossel (neste MVP é só um banner ou pegamos pelo index pro feed)
  const banner = position === 'feed_inline' 
    ? positionBanners[index % positionBanners.length] 
    : positionBanners[0]; // TODO: Implementar carrossel real para home_top depois se quiser

  if (!banner) return null;

  const content = (
    <div className={`relative w-full overflow-hidden rounded-[2rem] shadow-sm border border-gray-100 group ${className}`}>
      {banner.image_mobile_url ? (
         <picture>
           <source media="(max-width: 768px)" srcSet={banner.image_mobile_url} />
           <img 
             src={banner.image_url} 
             alt={banner.title} 
             className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
           />
         </picture>
      ) : (
         <img 
           src={banner.image_url} 
           alt={banner.title} 
           className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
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
