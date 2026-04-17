import React from 'react';
import { Sidebar } from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
  topContent?: React.ReactNode;
  showSidebar?: boolean;
}

export function MainLayout({ children, topContent, showSidebar = true }: MainLayoutProps) {
  return (
    <div className="max-w-[1440px] mx-auto px-0 md:px-8 py-0 md:py-6 flex flex-col items-start w-full">
      {topContent && (
        <div className="w-full mb-0 md:mb-6">
          {topContent}
        </div>
      )}
      <div className={`w-full ${showSidebar ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px]' : ''} gap-4 md:gap-8 items-start`}>
        <div className={`w-full min-w-0 ${showSidebar ? 'lg:contents' : ''}`}>
          {children}
        </div>
        {showSidebar && (
          <div className="hidden lg:block lg:col-start-2 lg:row-start-2 sticky top-28 self-start">
            <div className="max-h-[calc(100vh-140px)] overflow-y-auto pr-1 scrollbar-hide">
              <Sidebar />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
