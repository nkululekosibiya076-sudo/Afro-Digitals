import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  Compass,
  Lock,
  MessageCircle,
  PackageCheck,
  Sparkles,
  Tag,
  Video,
} from 'lucide-react';
import { AppView, NotificationItem } from '../types/marketplace';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  unreadCount: number;
  isSignedIn: boolean;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  onMarkAllRead: () => void;
  onSignIn: () => void;
}

type FilterTab = 'all' | 'drops' | 'sales' | 'orders' | 'messages';

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  unreadCount,
  isSignedIn,
  onBack,
  onNavigate,
  onMarkAllRead,
  onSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const tabUnreadCounts = useMemo(() => {
    const counts: Record<FilterTab, number> = {
      all: 0,
      drops: 0,
      sales: 0,
      orders: 0,
      messages: 0,
    };
    for (const item of notifications) {
      if (!item.unread) continue;
      counts.all += 1;
      if (item.kind === 'listing' || item.kind === 'reel') counts.drops += 1;
      else if (item.kind === 'sale') counts.sales += 1;
      else if (item.kind === 'order') counts.orders += 1;
      else if (item.kind === 'message') counts.messages += 1;
    }
    return counts;
  }, [notifications]);

  const filtered = useMemo(() => {
    switch (activeTab) {
      case 'drops':
        return notifications.filter((n) => n.kind === 'listing' || n.kind === 'reel');
      case 'sales':
        return notifications.filter((n) => n.kind === 'sale');
      case 'orders':
        return notifications.filter((n) => n.kind === 'order');
      case 'messages':
        return notifications.filter((n) => n.kind === 'message');
      default:
        return notifications;
    }
  }, [notifications, activeTab]);

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All Activity' },
    { id: 'drops', label: 'Drops & Reels' },
    { id: 'sales', label: 'Sales' },
    { id: 'orders', label: 'Orders & Proofs' },
    { id: 'messages', label: 'Messages' },
  ];

  const renderIcon = (kind: NotificationItem['kind']) => {
    switch (kind) {
      case 'sale':
        return <Tag className="w-4 h-4 text-[#F1641E]" />;
      case 'order':
        return <PackageCheck className="w-4 h-4 text-[#1F5E45]" />;
      case 'message':
        return <MessageCircle className="w-4 h-4 text-[#22304A]" />;
      case 'reel':
        return <Video className="w-4 h-4 text-[#F1641E]" />;
      default:
        return <Sparkles className="w-4 h-4 text-[#F1641E]" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#222222]">
      <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Clean Page Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-[#E5E5E5] hover:border-[#222222] flex items-center justify-center text-[#222222] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#222222] leading-tight">
                Notifications
              </h1>
              <p className="text-xs sm:text-sm text-[#595959] mt-0.5 truncate">
                Studio releases, proofs, version updates &amp; creator deals
              </p>
            </div>
          </div>

          {isSignedIn && notifications.length > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="px-4 min-h-[40px] rounded-full bg-white border border-[#E5E5E5] hover:border-[#222222] text-xs font-semibold text-[#222222] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#1F5E45]" />
              <span>
                {unreadCount > 0 ? `Mark ${unreadCount} read` : 'All caught up'}
              </span>
            </button>
          )}
        </div>

        {/* Clean Segmented Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const count = tabUnreadCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 min-h-[38px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#222222] text-white'
                    : 'bg-white border border-[#E5E5E5] text-[#595959] hover:text-[#222222]'
                }`}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={`tabular-nums text-[11px] font-bold ${
                      active ? 'text-[#FF8A50]' : 'text-[#F1641E]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Content Surface */}
        {!isSignedIn ? (
          <div className="bg-white border border-[#E5E5E5] rounded-3xl p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#222222]">
              Your Studio Feed Awaits
            </h2>
            <p className="text-sm text-[#595959] max-w-md mx-auto leading-relaxed">
              Sign in with Afro Digitals to receive studio release alerts, commission proof approvals, v2 download updates, and seller replies.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onSignIn}
                className="px-6 min-h-[42px] rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
              >
                Sign in to Afro Digitals
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'explore' })}
                className="px-5 min-h-[42px] rounded-full border border-[#D4D4D4] hover:border-[#222222] text-sm font-semibold text-[#222222] cursor-pointer"
              >
                Keep Exploring
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-[#E5E5E5] rounded-3xl p-8 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center mx-auto">
              <Bell className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#222222]">
              Quiet in this tab right now
            </h2>
            <p className="text-sm text-[#595959] max-w-md mx-auto leading-relaxed">
              Follow your favorite African digital studios, save items you love, or watch creator reels to fill this page with fresh releases and sales.
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
              <button
                type="button"
                onClick={() => onNavigate({ type: 'shops' })}
                className="px-5 min-h-[40px] rounded-full bg-[#222222] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Discover Studios</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'reels' })}
                className="px-5 min-h-[40px] rounded-full bg-[#F1641E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Watch Reels</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E5E5E5] rounded-3xl divide-y divide-[#F0EFEA] overflow-hidden shadow-sm">
            {filtered.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => onNavigate(notif.actionView)}
                className={`w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-center gap-4 transition-colors cursor-pointer ${
                  notif.unread
                    ? 'bg-[#FFF9F4] hover:bg-[#FFF4EA]'
                    : 'bg-white hover:bg-[#FAFAFA]'
                }`}
              >
                {/* Avatar or Warm Icon Bubble */}
                <div className="relative shrink-0">
                  {notif.avatarUrl ? (
                    <div className="w-11 h-11 rounded-full overflow-hidden border border-[#E5E5E5] bg-[#FAF3E8]">
                      <img
                        src={notif.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#FAF3E8] flex items-center justify-center">
                      {renderIcon(notif.kind)}
                    </div>
                  )}
                </div>

                {/* Message Text */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#222222] truncate">
                      {notif.title}
                    </p>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[#595959] line-clamp-2 leading-relaxed">
                    {notif.subtitle}
                  </p>
                  {notif.timestamp && (
                    <p className="text-[11px] text-[#767676] pt-0.5 tabular-nums">
                      {notif.timestamp.slice(0, 16).replace('T', ' · ')}
                    </p>
                  )}
                </div>

                {/* Action Cue */}
                <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[#F1641E]">
                  <span className="hidden sm:inline">
                    {notif.actionLabel || 'Open'}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
