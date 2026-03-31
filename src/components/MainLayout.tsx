import React from 'react';
import { Sidebar } from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
  topContent?: React.ReactNode;
  showSidebar?: boolean;
}

export function MainLayout({ children, topContent, showSidebar = true }: MainLayoutProps) {
  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 md:py-6 flex flex-col items-start overflow-x-hidden">
      {topContent && (
        <div className="w-full mb-4 md:mb-6">
          {topContent}
        </div>
      )}
      <div className="w-full flex flex-col lg:flex-row gap-4 md:gap-6 items-start">
        <div className="w-full lg:flex-grow min-w-0">
          {children}
        </div>
        {showSidebar && (
          <div className="hidden lg:block sticky top-28 shrink-0">
            <Sidebar />
          </div>
        )}
      </div>
    </div>
  );
}
