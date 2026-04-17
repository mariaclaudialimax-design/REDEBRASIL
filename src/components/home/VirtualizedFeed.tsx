
import React, { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Product } from '@/src/types';
import { ProductListCard } from '@/src/components/ProductListCard';

interface Props {
    products: Product[];
    loadMoreRef: React.RefCallback<Element>;
    hasMore: boolean;
}

export function VirtualizedFeed({ products, loadMoreRef, hasMore }: Props) {
    const parentRef = useRef<HTMLDivElement>(null);

    const rowVirtualizer = useVirtualizer({
        count: products.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => 180, // Estimated height of ProductListCard
        overscan: 5,
    });

    return (
        <div
            ref={parentRef}
            className="h-full overflow-y-auto scrollbar-hide"
            style={{ contain: 'strict' }}
        >
            <div
                style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: '100%',
                    position: 'relative',
                }}
            >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const product = products[virtualRow.index];
                    return (
                        <div
                            key={virtualRow.key}
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: `${virtualRow.size}px`,
                                transform: `translateY(${virtualRow.start}px)`,
                            }}
                        >
                            <ProductListCard product={product} />
                        </div>
                    );
                })}
            </div>
            
            {hasMore && (
                <div ref={loadMoreRef} className="py-10 text-center text-xs text-slate-400">
                    Carregando mais...
                </div>
            )}
        </div>
    );
}
