import React from 'react';
import { Film, Heart, Home, PackageCheck, Store } from 'lucide-react';
import { AppView } from '../types/marketplace';

interface MobileAppBarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  favoritesCount: number;
}

export const MobileAppBar: React.FC<MobileAppBarProps> = ({
  currentView,
  onNavigate,
  favoritesCount,
}) => {
  const tabs: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    view: AppView;
    active: boolean;
    count?: number;
  }[] = [
    {
      label: 'Home',
      icon: Home,
      view: { type: 'home' },
      active: currentView.type === 'home' || currentView.type === 'explore',
    },
    {
      label: 'Reels',
      icon: Film,
      view: { type: 'reels' },
      active: currentView.type === 'reels',
    },
    {
      label: 'Saved',
      icon: Heart,
      view: { type: 'favorites' },
      active: currentView.type === 'favorites',
      count: favoritesCount,
    },
    {
      label: 'Orders',
      icon: PackageCheck,
      view: { type: 'orders', tab: 'purchases' },
      active: currentView.type === 'orders',
    },
    {
      label: 'Sell',
      icon: Store,
      view: { type: 'sell' },
      active: currentView.type === 'sell' || currentView.type === 'shops' || currentView.type === 'shop',
    },
  ];

  return (
    <nav
      aria-label="Mobile app navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E1E3DF] px-2 py-1.5 flex items-center justify-around"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            key={tab.label}
            type="button"
            onClick={() => onNavigate(tab.view)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-3 min-h-[52px] rounded-xl min-w-[56px] transition-colors cursor-pointer ${
              tab.active ? 'text-[#F1641E]' : 'text-[#595959] hover:text-[#222222]'
            }`}
          >
            {tab.active && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#F1641E]"
              />
            )}
            <Icon className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-tight">{tab.label}</span>
            {typeof tab.count === 'number' && tab.count > 0 && (
              <span className="absolute top-1.5 right-2 text-[10px] font-bold text-[#F1641E] tabular-nums">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
