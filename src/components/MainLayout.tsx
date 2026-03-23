import React from 'react';
import { Sidebar } from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  return (
    <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col lg:flex-row gap-8 items-start">
      <div className="flex-grow min-w-0">
        {children}
      </div>
      <div className="hidden lg:block sticky top-28">
        <Sidebar />
      </div>
    </div>
  );
}
