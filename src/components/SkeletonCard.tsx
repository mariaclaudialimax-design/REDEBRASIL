
import React from 'react';

export function SkeletonCard() {
    return (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 animate-pulse flex gap-4">
            <div className="w-24 h-24 bg-slate-50 rounded-xl shrink-0" />
            <div className="flex-1 space-y-3 py-1">
                <div className="h-2 w-16 bg-slate-50 rounded" />
                <div className="h-4 w-full bg-slate-50 rounded" />
                <div className="h-4 w-2/3 bg-slate-50 rounded" />
                <div className="flex justify-between items-end mt-4">
                    <div className="h-6 w-24 bg-slate-50 rounded" />
                    <div className="h-10 w-28 bg-blue-50 rounded-full" />
                </div>
            </div>
        </div>
    );
}
