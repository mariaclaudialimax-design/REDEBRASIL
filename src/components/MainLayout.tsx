import React from 'react';
import { Sidebar } from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
  topContent?: React.ReactNode;
}

export function MainLayout({ children, topContent }: MainLayoutProps) {
  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 flex flex-col items-start overflow-x-hidden">
      {topContent && (
        <div className="w-full mb-8">
          {topContent}
        </div>
      )}
      <div className="w-full flex flex-col lg:flex-row gap-8 items-start">
        <div className="w-full lg:flex-grow min-w-0">
          {children}
        </div>
        <div className="hidden lg:block sticky top-28 shrink-0">
          <Sidebar />
        </div>
      </div>
    </div>
  );
}
