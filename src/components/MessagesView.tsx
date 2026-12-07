import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  Check,
  Copy,
  CornerUpLeft,
  MessageCircle,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Smile,
  SmilePlus,
  Sparkles,
  Sticker,
  Store,
  X,
} from 'lucide-react';
import { extractFriendlyErrorMessage } from '../firebase';
import {
  AppView,
  CurrencyCode,
  MessageItem,
  MessageThread,
  Order,
  Product,
  Shop,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import { getEffectiveProductPrice } from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';
import {
  CREATOR_STICKERS,
  CreatorStickerArt,
  QUICK_EMOJIS,
} from './CreatorStickers';

interface MessagesViewProps {
  threads: MessageThread[];
  shops: Shop[];
  products: Product[];
  orders?: Order[];
  currency: CurrencyCode;
  isAuthenticated: boolean;
  userUid?: string;
  initialThreadId?: string;
  initialShopId?: string;
  initialProductId?: string;
  initialBuyerUid?: string;
  onBack: () => void;
  onSignIn: () => void;
  onNavigate: (view: AppView) => void;
  onMarkThreadRead: (threadId: string) => void;
  onSendMessage: (params: {
    threadId?: string;
    shopId: string;
    productId?: string;
    buyerUid?: string;
    text: string;
    stickerId?: string;
    sharedProductId?: string;
  }) => Promise<string | undefined>;
  onReactToMessage: (
    threadId: string,
    messageId: string,
    reaction: string
  ) => Promise<void> | void;
}

const STARTER_PROMPTS = [
  'Hi! Is a commercial license available?',
  'Can this be customized for my brand?',
  'What software files are included?',
];

const SELLER_STARTER_PROMPTS = [
  'Hi! Thank you for your order — let me know your preferences.',
  'Working on your files now! Would you like any color adjustments?',
  'Your custom deliverable is nearly ready!',
];

const REACTION_CHOICES = ['❤️', '🔥', '😍', '👏', '✨'];

type InboxFilter = 'all' | 'unread' | 'buying' | 'selling';

function parseQuotedMessage(rawText: string): { quote?: string; body: string } {
  if (!rawText.startsWith('> ')) return { body: rawText };
  const idx = rawText.indexOf('\n');
  if (idx === -1) return { body: rawText };
  const quoteLine = rawText.slice(2, idx).replace(/^"|"$/g, '').trim();
  const body = rawText.slice(idx + 1).trimStart();
  return quoteLine ? { quote: quoteLine, body } : { body: rawText };
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  threads,
  shops,
  products,
  orders = [],
  currency,
  isAuthenticated,
  userUid,
  initialThreadId,
  initialShopId,
  initialProductId,
  initialBuyerUid,
  onBack,
  onSignIn,
  onNavigate,
  onMarkThreadRead,
  onSendMessage,
  onReactToMessage,
}) => {
  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    initialThreadId ?? null
  );
  const [draftShopId, setDraftShopId] = useState<string | null>(initialShopId ?? null);
  const [draftBuyerUid, setDraftBuyerUid] = useState<string | null>(
    initialBuyerUid ?? null
  );
  const [contextProductId, setContextProductId] = useState<string | undefined>(
    initialProductId
  );
  const [dismissedProductKey, setDismissedProductKey] = useState<string | null>(null);

  const [inboxSearch, setInboxSearch] = useState('');
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');

  const [messageDraft, setMessageDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; text: string } | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachProductOpen, setAttachProductOpen] = useState(false);
  const [actionMsgId, setActionMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastFailedPayload, setLastFailedPayload] = useState<{
    text?: string;
    stickerId?: string;
    sharedProductId?: string;
  } | null>(null);
  const [showShopMenu, setShowShopMenu] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastDeepLinkRef = useRef<string>('');

  // Sync route deep-link props without overriding an active manual chat on background updates
  useEffect(() => {
    const sig = `${initialThreadId ?? ''}|${initialShopId ?? ''}|${initialProductId ?? ''}|${initialBuyerUid ?? ''}`;
    const routeChanged = lastDeepLinkRef.current !== sig;
    lastDeepLinkRef.current = sig;

    if (initialThreadId) {
      setSelectedThreadId(initialThreadId);
      setDraftShopId(null);
      setDraftBuyerUid(null);
      setContextProductId(initialProductId);
      setSendError(null);
      return;
    }

    if (initialShopId) {
      const targetBuyerUid = initialBuyerUid ?? userUid;
      const existing = threads.find(
        (t) =>
          t.shopId === initialShopId &&
          (!targetBuyerUid || t.buyerUid === targetBuyerUid)
      );
      if (existing) {
        setSelectedThreadId(existing.id);
        setDraftShopId(null);
        setDraftBuyerUid(null);
      } else {
        setSelectedThreadId(null);
        setDraftShopId(initialShopId);
        setDraftBuyerUid(initialBuyerUid ?? null);
      }
      if (routeChanged) {
        setContextProductId(initialProductId);
        setDismissedProductKey(null);
        setSendError(null);
      }
      return;
    }

    if (routeChanged) {
      setSelectedThreadId(null);
      setDraftShopId(null);
      setDraftBuyerUid(null);
      setContextProductId(undefined);
      setSendError(null);
    }
  }, [initialThreadId, initialShopId, initialProductId, initialBuyerUid, threads.length, userUid]);

  const activeThread = useMemo(() => {
    if (selectedThreadId) {
      return threads.find((t) => t.id === selectedThreadId) ?? null;
    }
    if (draftShopId) {
      const targetBuyerUid = draftBuyerUid ?? userUid;
      return (
        threads.find(
          (t) =>
            t.shopId === draftShopId &&
            (!targetBuyerUid || t.buyerUid === targetBuyerUid)
        ) ?? null
      );
    }
    return null;
  }, [selectedThreadId, draftShopId, draftBuyerUid, threads, userUid]);

  const activeShop = useMemo(() => {
    const sid = activeThread?.shopId ?? draftShopId;
    return sid ? shopMap.get(sid) ?? null : null;
  }, [activeThread?.shopId, draftShopId, shopMap]);

  const activeBuyerUid = activeThread?.buyerUid ?? draftBuyerUid ?? userUid;
  const isSellerView = Boolean(
    userUid &&
      activeShop &&
      ((activeThread && activeThread.sellerUid === userUid && activeThread.buyerUid !== userUid) ||
        (!activeThread &&
          activeShop.ownerUid === userUid &&
          draftBuyerUid &&
          draftBuyerUid !== userUid))
  );

  // Match orders linked to this conversation for authentic seller/buyer context
  const matchingOrders = useMemo(() => {
    if (!activeShop || !activeBuyerUid) return [];
    return orders.filter(
      (ord) =>
        ord.buyerUid === activeBuyerUid &&
        (ord.sellerUid === activeShop.ownerUid ||
          ord.items.some((i) => i.shopId === activeShop.id))
    );
  }, [orders, activeShop, activeBuyerUid]);

  const activeCollectorLabel = useMemo(() => {
    const email = matchingOrders[0]?.buyerEmail;
    if (email) {
      const prefix = email.split('@')[0];
      return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return 'Collector Inquiry';
  }, [matchingOrders]);

  const isChatOpen = Boolean(activeThread || activeShop);

  const pinnedProduct = useMemo(() => {
    const pid = contextProductId ?? activeThread?.productId;
    if (!pid) return undefined;
    const threadKey = `${activeThread?.id ?? draftShopId ?? 'draft'}:${pid}`;
    if (dismissedProductKey === threadKey) return undefined;
    return productMap.get(pid);
  }, [contextProductId, activeThread?.productId, activeThread?.id, draftShopId, dismissedProductKey, productMap]);

  const shopCatalog = useMemo(() => {
    if (!activeShop) return [];
    const fromShop = products.filter(
      (p) => p.shopId === activeShop.id && p.status === 'active'
    );
    return fromShop.length > 0
      ? fromShop.slice(0, 12)
      : products.filter((p) => p.status === 'active').slice(0, 8);
  }, [activeShop, products]);

  // Auto-scroll to latest message inside chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, activeThread?.id]);

  // Mark thread read when opened
  useEffect(() => {
    if (activeThread?.id && activeThread.unread) {
      onMarkThreadRead(activeThread.id);
    }
  }, [activeThread?.id, activeThread?.unread, onMarkThreadRead]);

  const hasSellerThreads = useMemo(
    () =>
      Boolean(
        userUid &&
          (threads.some((t) => t.sellerUid === userUid && t.buyerUid !== userUid) ||
            shops.some((s) => s.ownerUid === userUid))
      ),
    [threads, shops, userUid]
  );

  const unreadCountTotal = useMemo(
    () => threads.filter((t) => t.unread).length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = inboxSearch.trim().toLowerCase();
    return threads.filter((t) => {
      const isSeller = Boolean(userUid && t.sellerUid === userUid && t.buyerUid !== userUid);
      if (inboxFilter === 'unread' && !t.unread) return false;
      if (inboxFilter === 'buying' && isSeller) return false;
      if (inboxFilter === 'selling' && !isSeller) return false;

      if (!q) return true;
      const s = shopMap.get(t.shopId);
      const ordEmail = orders.find(
        (o) =>
          o.buyerUid === t.buyerUid &&
          (o.sellerUid === t.sellerUid || o.items.some((i) => i.shopId === t.shopId))
      )?.buyerEmail;
      return (
        (s?.name.toLowerCase().includes(q) ?? false) ||
        t.subject.toLowerCase().includes(q) ||
        (t.lastMessage?.toLowerCase().includes(q) ?? false) ||
        (ordEmail?.toLowerCase().includes(q) ?? false) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q))
      );
    });
  }, [threads, inboxSearch, inboxFilter, shopMap, orders, userUid]);

  const modalStudios = useMemo(() => {
    const q = newChatSearch.trim().toLowerCase();
    return shops.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.tagline.toLowerCase().includes(q)
      );
    });
  }, [shops, newChatSearch]);

  const openChatWithShop = (shop: Shop) => {
    const existing = threads.find(
      (t) => t.shopId === shop.id && (!userUid || t.buyerUid === userUid)
    );
    if (existing) {
      setSelectedThreadId(existing.id);
      setDraftShopId(null);
      setDraftBuyerUid(null);
      if (existing.unread) onMarkThreadRead(existing.id);
    } else {
      setSelectedThreadId(null);
      setDraftShopId(shop.id);
      setDraftBuyerUid(null);
    }
    setContextProductId(undefined);
    setDismissedProductKey(null);
    setReplyingTo(null);
    setSendError(null);
    setStickerOpen(false);
    setEmojiOpen(false);
    setAttachProductOpen(false);
    setNewChatModalOpen(false);
    setActionMsgId(null);
  };

  const handleCloseChatOnMobile = () => {
    if (
      (initialShopId && (draftShopId === initialShopId || activeThread?.shopId === initialShopId)) ||
      (initialThreadId && activeThread?.id === initialThreadId)
    ) {
      onBack();
      return;
    }
    setSelectedThreadId(null);
    setDraftShopId(null);
    setDraftBuyerUid(null);
    setContextProductId(undefined);
    setReplyingTo(null);
    setSendError(null);
    setShowShopMenu(false);
    setActionMsgId(null);
  };

  const sendPayload = async (opts: {
    text?: string;
    stickerId?: string;
    sharedProductId?: string;
  }) => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    const targetShopId = activeThread?.shopId ?? draftShopId;
    if (!targetShopId) return;

    const rawText = (opts.text ?? '').trim();
    if (!rawText && !opts.stickerId && !opts.sharedProductId) return;

    const finalText =
      replyingTo && rawText
        ? `> "${replyingTo.text.slice(0, 90)}"\n${rawText}`
        : rawText;

    setSending(true);
    setSendError(null);
    setLastFailedPayload(null);

    try {
      const createdThreadId = await onSendMessage({
        threadId: activeThread?.id,
        shopId: targetShopId,
        productId: contextProductId ?? activeThread?.productId,
        buyerUid: activeThread?.buyerUid ?? draftBuyerUid ?? undefined,
        text: finalText,
        stickerId: opts.stickerId,
        sharedProductId: opts.sharedProductId,
      });

      if (createdThreadId && !activeThread) {
        setSelectedThreadId(createdThreadId);
        setDraftShopId(null);
        setDraftBuyerUid(null);
      }

      if (opts.text !== undefined) {
        setMessageDraft('');
      }
      setReplyingTo(null);
      setStickerOpen(false);
      setEmojiOpen(false);
      setAttachProductOpen(false);
    } catch (err) {
      setLastFailedPayload(opts);
      setSendError(
        extractFriendlyErrorMessage(
          err,
          'Could not send your message right now. Tap Retry to try again.'
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleReactSafe = async (threadId: string, msgId: string, reaction: string) => {
    setActionMsgId(null);
    try {
      await onReactToMessage(threadId, msgId, reaction);
    } catch (err) {
      setSendError(extractFriendlyErrorMessage(err, 'Unable to update reaction right now.'));
    }
  };

  const handleCopyText = (msgId: string, rawText: string) => {
    const parsed = parseQuotedMessage(rawText);
    void navigator.clipboard?.writeText(parsed.body || rawText);
    setCopiedMsgId(msgId);
    setTimeout(() => {
      setCopiedMsgId((curr) => (curr === msgId ? null : curr));
    }, 1500);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPayload({ text: messageDraft });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-[100dvh] bg-white flex flex-col">
        <header className="h-14 px-4 border-b border-[#EFEFEF] flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="font-display text-lg font-semibold text-[#222222]">Messages</span>
          <span className="w-11" />
        </header>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-sm w-full text-center space-y-5">
            <BrandLogo size="xl" className="mx-auto rounded-2xl shadow-sm" />
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-semibold text-[#222222]">
                Direct Messages
              </h1>
              <p className="text-sm text-[#595959] leading-relaxed">
                Sign in to Afro Digitals to chat directly with creative studios, share digital listings, send stickers, and manage custom briefs.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full min-h-[46px] py-3 rounded-full bg-[#FE2C55] hover:bg-[#E02449] text-white text-sm font-bold cursor-pointer"
            >
              Sign in to Afro Digitals
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] bg-white text-[#222222] flex overflow-hidden">
      {/* LEFT PANE: TikTok Inbox List */}
      <aside
        className={`${
          isChatOpen ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-[375px] flex-col border-r border-[#EFEFEF] bg-white h-full shrink-0`}
      >
        {/* TikTok Inbox Header */}
        <header className="h-14 px-3 border-b border-[#EFEFEF] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to marketplace"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-1.5">
            <h1 className="text-base font-bold text-[#222222]">Messages</h1>
            {unreadCountTotal > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                {unreadCountTotal}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setNewChatSearch('');
              setNewChatModalOpen(true);
            }}
            aria-label="Start new chat"
            title="Start new message"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </header>

        {/* Search Input + Inbox Filters */}
        <div className="px-4 pt-3 pb-2 space-y-2.5 shrink-0">
          <div className="flex items-center gap-2 bg-[#F1F1F2] rounded-full px-3.5 py-2">
            <Search className="w-4 h-4 text-[#767676] shrink-0" />
            <input
              type="text"
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="Search messages, orders or studios"
              className="flex-1 bg-transparent text-sm text-[#222222] placeholder:text-[#767676] focus:outline-none min-w-0"
            />
            {inboxSearch && (
              <button
                type="button"
                onClick={() => setInboxSearch('')}
                aria-label="Clear search"
                className="p-1 text-[#767676] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                ['all', `All (${threads.length})`],
                ['unread', `Unread (${unreadCountTotal})`],
                ['buying', 'Studios'],
                ...(hasSellerThreads ? [['selling', 'Collectors'] as const] : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setInboxFilter(key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  inboxFilter === key
                    ? 'bg-[#161823] text-white'
                    : 'bg-[#F1F1F2] text-[#595959] hover:text-[#222222]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* TikTok-Style Horizontal Quick-DM Studios Circles */}
        {shops.length > 0 && (
          <div className="px-4 py-2.5 border-y border-[#F4F4F4] shrink-0">
            <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-0.5">
              {shops.slice(0, 12).map((s) => {
                const isSelected = activeShop?.id === s.id && !isSellerView;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openChatWithShop(s)}
                    className="flex flex-col items-center gap-1 w-14 shrink-0 cursor-pointer group"
                  >
                    <div
                      className={`relative w-13 h-13 rounded-full p-0.5 ${
                        isSelected
                          ? 'bg-gradient-to-tr from-[#FE2C55] to-[#F1641E]'
                          : 'bg-[#EAEAEA] group-hover:bg-[#F1641E]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white bg-[#222222] text-white flex items-center justify-center text-sm font-bold">
                        {s.avatarUrl ? (
                          <img
                            src={s.avatarUrl}
                            alt={s.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          s.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-[#25D366] border-2 border-white"
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#222222] truncate w-full text-center">
                      {s.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inbox Thread List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#F7F7F7]">
          {filteredThreads.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center mx-auto">
                <MessageCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#222222]">
                {threads.length === 0
                  ? 'No direct messages yet'
                  : 'No conversations in this filter'}
              </p>
              <p className="text-xs text-[#595959] leading-relaxed">
                {threads.length === 0
                  ? 'Tap any studio circle above or hit + to start a direct chat.'
                  : 'Try clearing your search or switching back to All messages.'}
              </p>
              {threads.length === 0 && (
                <button
                  type="button"
                  onClick={() => setNewChatModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#161823] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Message a Studio</span>
                </button>
              )}
            </div>
          ) : (
            filteredThreads.map((t) => {
              const shop = shopMap.get(t.shopId);
              const isSeller = Boolean(userUid && t.sellerUid === userUid && t.buyerUid !== userUid);
              const buyerOrder = isSeller
                ? orders.find(
                    (o) =>
                      o.buyerUid === t.buyerUid &&
                      (o.sellerUid === t.sellerUid || o.items.some((i) => i.shopId === t.shopId))
                  )
                : undefined;
              const buyerDisplay = buyerOrder?.buyerEmail
                ? buyerOrder.buyerEmail.split('@')[0]
                : 'Collector';
              const isSelected = activeThread?.id === t.id;
              const lastMsgObj = t.messages[t.messages.length - 1];
              const rawPreview =
                lastMsgObj?.text ||
                (lastMsgObj?.stickerId
                  ? 'Sent a cute sticker ✨'
                  : lastMsgObj?.sharedProductId
                  ? 'Shared a digital product 🛍️'
                  : t.lastMessage) ||
                t.subject;
              const previewText = parseQuotedMessage(rawPreview).body || rawPreview;
              const timeLabel = lastMsgObj?.timestamp || '';

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedThreadId(t.id);
                    setDraftShopId(null);
                    setDraftBuyerUid(null);
                    setContextProductId(t.productId);
                    setDismissedProductKey(null);
                    setReplyingTo(null);
                    setSendError(null);
                    setActionMsgId(null);
                    if (t.unread) onMarkThreadRead(t.id);
                  }}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#FAF8F5]' : 'bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-full overflow-hidden flex items-center justify-center font-bold shrink-0 ${
                      isSeller
                        ? 'bg-[#1F5E45] text-white'
                        : 'bg-[#222222] text-white'
                    }`}
                  >
                    {!isSeller && shop?.avatarUrl ? (
                      <img
                        src={shop.avatarUrl}
                        alt={shop.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (isSeller ? buyerDisplay : shop?.name ?? 'S')
                        .charAt(0)
                        .toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#222222] truncate">
                        {isSeller
                          ? `${buyerDisplay}${buyerOrder ? ` · ${buyerOrder.orderNumber}` : ''}`
                          : shop?.name ?? 'Creator Studio'}
                      </p>
                      {timeLabel && (
                        <span className="text-[11px] text-[#767676] shrink-0 tabular-nums">
                          {timeLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          t.unread ? 'font-semibold text-[#222222]' : 'text-[#595959]'
                        }`}
                      >
                        {previewText}
                      </p>
                      {t.unread && (
                        <span
                          aria-label="Unread"
                          className="w-2.5 h-2.5 rounded-full bg-[#FE2C55] shrink-0"
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Full-Page TikTok Chat Interior */}
      <main
        className={`${
          isChatOpen ? 'flex' : 'hidden lg:flex'
        } flex-1 flex-col bg-white h-full min-w-0 relative`}
      >
        {isChatOpen && activeShop ? (
          <>
            {/* Backdrop to dismiss header menu if open */}
            {showShopMenu && (
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowShopMenu(false)}
                aria-hidden="true"
              />
            )}

            {/* Sticky TikTok Chat Top Header */}
            <header className="h-14 sm:h-16 px-3 sm:px-5 border-b border-[#EFEFEF] flex items-center justify-between gap-3 bg-white shrink-0 relative z-20">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseChatOnMobile}
                  aria-label="Back"
                  className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      isSellerView
                        ? { type: 'sell', tab: 'orders' }
                        : { type: 'shop', shopId: activeShop.id }
                    )
                  }
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                >
                  <div
                    className={`w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-bold shrink-0 ${
                      isSellerView ? 'bg-[#1F5E45] text-white' : 'bg-[#222222] text-white'
                    }`}
                  >
                    {!isSellerView && activeShop.avatarUrl ? (
                      <img
                        src={activeShop.avatarUrl}
                        alt={activeShop.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (isSellerView ? activeCollectorLabel : activeShop.name)
                        .charAt(0)
                        .toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#222222] group-hover:underline truncate">
                      {isSellerView ? activeCollectorLabel : activeShop.name}
                    </p>
                    <p className="text-[11px] text-[#595959] truncate">
                      {isSellerView
                        ? matchingOrders[0]
                          ? `Order ${matchingOrders[0].orderNumber} · ${activeShop.name}`
                          : `Collector chat · ${activeShop.name}`
                        : `@${activeShop.slug} · Replies ${activeShop.responseTime.toLowerCase()}`}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 relative z-20">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      isSellerView
                        ? { type: 'sell', tab: 'orders' }
                        : { type: 'shop', shopId: activeShop.id }
                    )
                  }
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E5E5E5] hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer whitespace-nowrap"
                >
                  {isSellerView ? (
                    <>
                      <Package className="w-3.5 h-3.5 text-[#1F5E45]" />
                      <span>Order Queue</span>
                    </>
                  ) : (
                    <>
                      <Store className="w-3.5 h-3.5 text-[#F1641E]" />
                      <span>View Shop</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowShopMenu((v) => !v)}
                  aria-label="Conversation options"
                  className="min-w-[40px] min-h-[40px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>

                {showShopMenu && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-[#E5E5E5] rounded-2xl shadow-xl py-1.5 z-30">
                    {isSellerView && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowShopMenu(false);
                          onNavigate({ type: 'sell', tab: 'orders' });
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1F5E45] hover:bg-[#FAFAFA] cursor-pointer"
                      >
                        Manage Buyer Order
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowShopMenu(false);
                        onNavigate({ type: 'shop', shopId: activeShop.id });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      Open Studio Storefront
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowShopMenu(false);
                        onNavigate({ type: 'profile', shopId: activeShop.id });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      View Creator Profile
                    </button>
                  </div>
                )}
              </div>
            </header>

            {/* Optional Pinned Product Banner (dismissible) */}
            {pinnedProduct && (
              <div className="px-3 sm:px-5 py-2.5 bg-[#FAF8F5] border-b border-[#EFEFEF] flex items-center justify-between gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ type: 'product', productId: pinnedProduct.id })
                  }
                  className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-white border border-[#E5E5E5] shrink-0">
                    <ArtworkPreview
                      imageUrl={pinnedProduct.imageUrl}
                      artworkTheme={pinnedProduct.artworkTheme}
                      title={pinnedProduct.title}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#222222] truncate">
                      {pinnedProduct.title}
                    </p>
                    <p className="text-xs font-bold text-[#F1641E] tabular-nums">
                      {formatCurrency(
                        getEffectiveProductPrice(pinnedProduct, activeShop, { currency })
                          .unitPrice,
                        currency
                      )}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void sendPayload({
                        text: isSellerView
                          ? `Sharing "${pinnedProduct.title}" for your project`
                          : `Question about "${pinnedProduct.title}"`,
                        sharedProductId: pinnedProduct.id,
                      })
                    }
                    className="px-3.5 py-1.5 rounded-full bg-white border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    Send in Chat
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss pinned listing"
                    onClick={() =>
                      setDismissedProductKey(
                        `${activeThread?.id ?? draftShopId ?? 'draft'}:${pinnedProduct.id}`
                      )
                    }
                    className="p-1.5 rounded-full text-[#767676] hover:text-[#222222] hover:bg-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable TikTok Interior Message Stream */}
            <div
              className="flex-1 overflow-y-auto px-3 sm:px-6 py-5 space-y-3.5 bg-white"
              onClick={() => setActionMsgId(null)}
            >
              {/* Centered Conversation Intro Card */}
              <div className="py-4 text-center space-y-2.5 max-w-xs mx-auto">
                <div
                  className={`w-16 h-16 rounded-full overflow-hidden mx-auto flex items-center justify-center text-xl font-bold shadow-sm ${
                    isSellerView ? 'bg-[#1F5E45] text-white' : 'bg-[#222222] text-white'
                  }`}
                >
                  {!isSellerView && activeShop.avatarUrl ? (
                    <img
                      src={activeShop.avatarUrl}
                      alt={activeShop.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (isSellerView ? activeCollectorLabel : activeShop.name)
                      .charAt(0)
                      .toUpperCase()
                  )}
                </div>
                <div>
                  <p className="text-base font-bold text-[#222222]">
                    {isSellerView ? activeCollectorLabel : activeShop.name}
                  </p>
                  <p className="text-xs text-[#595959]">
                    {isSellerView
                      ? activeThread?.subject || `Direct collector message · ${activeShop.name}`
                      : `@${activeShop.slug} · ${activeShop.location}`}
                  </p>
                </div>
                <p className="text-xs text-[#767676] leading-relaxed">
                  {isSellerView
                    ? matchingOrders[0]
                      ? `Order ${matchingOrders[0].orderNumber} (${formatCurrency(matchingOrders[0].total, matchingOrders[0].currency)})`
                      : 'Keep communication, briefs, and custom proofs organized here.'
                    : activeShop.tagline}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      isSellerView
                        ? { type: 'sell', tab: 'orders' }
                        : { type: 'shop', shopId: activeShop.id }
                    )
                  }
                  className="px-4 py-1.5 rounded-full bg-[#F1F1F2] hover:bg-[#E5E5E7] text-xs font-semibold text-[#222222] cursor-pointer"
                >
                  {isSellerView ? 'View Order Details' : 'View Profile & Listings'}
                </button>
              </div>

              {/* Conversation Messages */}
              {(activeThread?.messages ?? []).map((msg: MessageItem) => {
                const isMine = userUid
                  ? msg.senderUid === userUid
                  : msg.sender === 'buyer';
                const sharedProd = msg.sharedProductId
                  ? productMap.get(msg.sharedProductId)
                  : undefined;
                const sharedPriced = sharedProd
                  ? getEffectiveProductPrice(
                      sharedProd,
                      shopMap.get(sharedProd.shopId),
                      { currency }
                    )
                  : null;
                const showActions = actionMsgId === msg.id;
                const parsedMsg = msg.text ? parseQuotedMessage(msg.text) : { body: '' };

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${
                      isMine ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isMine && (
                      <div
                        className={`w-7 h-7 rounded-full overflow-hidden flex items-center justify-center text-[11px] font-bold shrink-0 mb-4 ${
                          isSellerView
                            ? 'bg-[#1F5E45] text-white'
                            : 'bg-[#222222] text-white'
                        }`}
                      >
                        {!isSellerView && activeShop.avatarUrl ? (
                          <img
                            src={activeShop.avatarUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (isSellerView ? activeCollectorLabel : activeShop.name)
                            .charAt(0)
                            .toUpperCase()
                        )}
                      </div>
                    )}

                    <div
                      className={`flex flex-col max-w-[82%] sm:max-w-[66%] ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="relative flex items-center gap-1.5">
                        {isMine && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setActionMsgId(showActions ? null : msg.id);
                            }}
                            aria-label="Message actions"
                            className="p-1.5 rounded-full hover:bg-[#F4F4F4] text-[#9A9A9A] hover:text-[#222222] transition-colors cursor-pointer"
                          >
                            <SmilePlus className="w-4 h-4" />
                          </button>
                        )}

                        <div className="space-y-1.5 relative">
                          {/* Touch-First Floating TikTok Reaction + Reply + Copy Bar */}
                          {showActions && activeThread && (
                            <div
                              onClick={(ev) => ev.stopPropagation()}
                              className={`absolute bottom-full mb-2 z-20 flex items-center gap-1 bg-white border border-[#E5E5E5] rounded-full px-2 py-1 shadow-xl ${
                                isMine ? 'right-0' : 'left-0'
                              }`}
                            >
                              {REACTION_CHOICES.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() =>
                                    void handleReactSafe(
                                      activeThread.id,
                                      msg.id,
                                      msg.reaction === em ? '' : em
                                    )
                                  }
                                  className={`w-8 h-8 rounded-full text-base flex items-center justify-center cursor-pointer transition-transform active:scale-90 ${
                                    msg.reaction === em
                                      ? 'bg-[#FFE4E8] ring-1 ring-[#FE2C55]'
                                      : 'hover:bg-[#F4F4F4]'
                                  }`}
                                >
                                  {em}
                                </button>
                              ))}
                              <span className="w-px h-4 bg-[#E5E5E5] mx-0.5" />
                              {parsedMsg.body && (
                                <>
                                  <button
                                    type="button"
                                    aria-label="Reply to message"
                                    onClick={() => {
                                      setReplyingTo({ id: msg.id, text: parsedMsg.body });
                                      setActionMsgId(null);
                                      inputRef.current?.focus();
                                    }}
                                    className="w-8 h-8 rounded-full hover:bg-[#F4F4F4] text-[#222222] flex items-center justify-center cursor-pointer"
                                  >
                                    <CornerUpLeft className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Copy message text"
                                    onClick={() => {
                                      handleCopyText(msg.id, msg.text);
                                      setActionMsgId(null);
                                    }}
                                    className="w-8 h-8 rounded-full hover:bg-[#F4F4F4] text-[#222222] flex items-center justify-center cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                          {/* Shared Digital Listing Card inside Chat */}
                          {sharedProd && sharedPriced && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({ type: 'product', productId: sharedProd.id })
                              }
                              className="w-60 rounded-2xl overflow-hidden border border-[#E5E5E5] bg-white text-left shadow-xs hover:border-[#222222] transition-colors cursor-pointer block"
                            >
                              <div className="aspect-[16/10] bg-[#F7F5F2]">
                                <ArtworkPreview
                                  imageUrl={sharedProd.imageUrl}
                                  artworkTheme={sharedProd.artworkTheme}
                                  title={sharedProd.title}
                                />
                              </div>
                              <div className="p-2.5 space-y-0.5">
                                <p className="text-xs font-semibold text-[#222222] truncate">
                                  {sharedProd.title}
                                </p>
                                <p className="text-xs font-bold text-[#F1641E] tabular-nums">
                                  {formatCurrency(sharedPriced.unitPrice, currency)}
                                </p>
                              </div>
                            </button>
                          )}

                          {/* Cute Sticker inside Chat */}
                          {msg.stickerId && (
                            <div
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setActionMsgId(showActions ? null : msg.id);
                              }}
                              className={`cursor-pointer ${
                                isMine ? 'flex justify-end' : 'flex justify-start'
                              }`}
                            >
                              <CreatorStickerArt stickerId={msg.stickerId} size="lg" />
                            </div>
                          )}

                          {/* Text Message Bubble (Tap to open actions) */}
                          {msg.text && (
                            <div
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setActionMsgId(showActions ? null : msg.id);
                              }}
                              className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words cursor-pointer transition-opacity ${
                                isMine
                                  ? 'bg-[#FE2C55] text-white rounded-br-sm'
                                  : 'bg-[#F1F1F2] text-[#222222] rounded-bl-sm'
                              }`}
                            >
                              {parsedMsg.quote && (
                                <div
                                  className={`mb-1.5 pl-2.5 border-l-2 text-xs italic opacity-85 line-clamp-2 ${
                                    isMine
                                      ? 'border-white/70 text-white/95'
                                      : 'border-[#F1641E] text-[#595959]'
                                  }`}
                                >
                                  {parsedMsg.quote}
                                </div>
                              )}
                              <span>{parsedMsg.body}</span>
                            </div>
                          )}

                          {/* Applied Emoji Reaction Badge */}
                          {msg.reaction && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                if (activeThread) {
                                  void handleReactSafe(activeThread.id, msg.id, '');
                                }
                              }}
                              className={`inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-[#E5E5E5] shadow-xs text-xs -mt-2 cursor-pointer ${
                                isMine ? 'ml-auto block' : ''
                              }`}
                              title="Tap to remove reaction"
                            >
                              {msg.reaction}
                            </button>
                          )}
                        </div>

                        {!isMine && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setActionMsgId(showActions ? null : msg.id);
                            }}
                            aria-label="Message actions"
                            className="p-1.5 rounded-full hover:bg-[#F4F4F4] text-[#9A9A9A] hover:text-[#222222] transition-colors cursor-pointer"
                          >
                            <SmilePlus className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-1 px-1">
                        <span className="text-[10px] text-[#8E8E93]">{msg.timestamp}</span>
                        {copiedMsgId === msg.id && (
                          <span className="text-[10px] font-semibold text-[#1F5E45]">
                            Copied
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Friendly Quick-Start Prompts when chat is empty */}
              {(!activeThread || activeThread.messages.length === 0) && (
                <div className="pt-4 flex flex-wrap items-center justify-center gap-2">
                  {(isSellerView ? SELLER_STARTER_PROMPTS : STARTER_PROMPTS).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendPayload({ text: prompt })}
                      className="px-3.5 py-2 rounded-full bg-[#FAF3E8] hover:bg-[#FDEBD2] text-xs font-medium text-[#222222] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Inline Send Error Banner with Retry */}
            {sendError && (
              <div className="px-4 py-2.5 bg-red-50 border-t border-red-200 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs text-red-700 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{sendError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {lastFailedPayload && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void sendPayload(lastFailedPayload)}
                      className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={() => setSendError(null)}
                    className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Expandable Drawers Above Bottom Bar */}
            {attachProductOpen && (
              <div className="border-t border-[#EFEFEF] bg-[#FAFAFA] px-4 py-3 space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-[#F1641E]" />
                    <span>Share a Digital Product in Chat</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setAttachProductOpen(false)}
                    className="text-[#595959] hover:text-[#222222] cursor-pointer p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {shopCatalog.length === 0 ? (
                  <p className="text-xs text-[#595959]">No active listings to share yet.</p>
                ) : (
                  <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {shopCatalog.map((prod) => {
                      const priced = getEffectiveProductPrice(
                        prod,
                        shopMap.get(prod.shopId),
                        { currency }
                      );
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          disabled={sending}
                          onClick={() =>
                            void sendPayload({
                              text: `Shared "${prod.title}"`,
                              sharedProductId: prod.id,
                            })
                          }
                          className="w-36 shrink-0 rounded-xl bg-white border border-[#E5E5E5] hover:border-[#F1641E] p-2 text-left space-y-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <div className="aspect-[16/10] rounded-lg overflow-hidden bg-[#F7F5F2]">
                            <ArtworkPreview
                              imageUrl={prod.imageUrl}
                              artworkTheme={prod.artworkTheme}
                              title={prod.title}
                            />
                          </div>
                          <p className="text-[11px] font-semibold text-[#222222] truncate">
                            {prod.title}
                          </p>
                          <p className="text-[11px] font-bold text-[#F1641E] tabular-nums">
                            {formatCurrency(priced.unitPrice, currency)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {stickerOpen && (
              <div className="border-t border-[#EFEFEF] bg-[#FAFAFA] px-4 py-3 space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#FE2C55]" />
                    <span>Tap a Creator Sticker to Send</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setStickerOpen(false)}
                    className="text-[#595959] hover:text-[#222222] cursor-pointer p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {CREATOR_STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendPayload({ stickerId: st.id })}
                      className="shrink-0 hover:scale-105 transition-transform cursor-pointer disabled:opacity-50"
                    >
                      <CreatorStickerArt stickerId={st.id} size="md" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {emojiOpen && (
              <div className="border-t border-[#EFEFEF] bg-[#FAFAFA] px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setMessageDraft((d) => `${d}${em}`);
                      inputRef.current?.focus();
                    }}
                    className="w-9 h-9 rounded-full hover:bg-white text-lg flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* Reply / Quote Indicator Bar */}
            {replyingTo && (
              <div className="px-4 py-2 bg-[#FAF8F5] border-t border-[#EFEFEF] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0 text-xs text-[#595959]">
                  <CornerUpLeft className="w-3.5 h-3.5 text-[#FE2C55] shrink-0" />
                  <span className="truncate">
                    Replying to: <strong className="text-[#222222]">{replyingTo.text}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancel reply"
                  className="p-1 text-[#767676] hover:text-[#222222] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Sticky TikTok Chat Bottom Composer */}
            <form
              onSubmit={handleFormSubmit}
              className="px-3 sm:px-5 py-3 border-t border-[#EFEFEF] bg-white flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setAttachProductOpen((v) => !v);
                  setStickerOpen(false);
                  setEmojiOpen(false);
                }}
                aria-label="Share a digital product"
                title="Share product listing"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  attachProductOpen
                    ? 'bg-[#222222] text-white'
                    : 'bg-[#F1F1F2] hover:bg-[#E5E5E7] text-[#222222]'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
              </button>

              <div className="flex-1 flex items-center gap-1 bg-[#F1F1F2] rounded-full px-3.5 py-2 border border-transparent focus-within:border-[#222222] focus-within:bg-white transition-colors min-w-0">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={1400}
                  value={messageDraft}
                  onChange={(e) => setMessageDraft(e.target.value)}
                  placeholder={
                    isSellerView
                      ? `Reply to ${activeCollectorLabel}...`
                      : `Message ${activeShop.name}...`
                  }
                  className="flex-1 bg-transparent text-sm text-[#222222] placeholder:text-[#767676] focus:outline-none min-w-0"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMessageDraft((d) => `${d}@${activeShop.slug} `);
                    inputRef.current?.focus();
                  }}
                  aria-label="Mention studio"
                  className="p-1.5 text-[#595959] hover:text-[#222222] cursor-pointer"
                >
                  <AtSign className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStickerOpen((v) => !v);
                    setEmojiOpen(false);
                    setAttachProductOpen(false);
                  }}
                  aria-label="Send cute sticker"
                  className={`p-1.5 transition-colors cursor-pointer ${
                    stickerOpen ? 'text-[#FE2C55]' : 'text-[#595959] hover:text-[#222222]'
                  }`}
                >
                  <Sticker className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmojiOpen((v) => !v);
                    setStickerOpen(false);
                    setAttachProductOpen(false);
                  }}
                  aria-label="Insert emoji"
                  className={`p-1.5 transition-colors cursor-pointer ${
                    emojiOpen ? 'text-[#F1641E]' : 'text-[#595959] hover:text-[#222222]'
                  }`}
                >
                  <Smile className="w-4 h-4" />
                </button>
              </div>

              <button
                type="submit"
                disabled={sending || !messageDraft.trim()}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-[#FE2C55] hover:bg-[#E02449] disabled:opacity-35 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          /* Desktop Empty Chat Selection State */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-[#FAFAFA]">
            <div className="w-16 h-16 rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center text-[#FE2C55] shadow-xs">
              <MessageCircle className="w-7 h-7" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#222222]">
              Your Studio Messages
            </h2>
            <p className="text-sm text-[#595959] max-w-sm leading-relaxed">
              Pick a studio conversation on the left, tap any avatar, or start a new chat to send stickers, discuss custom commissions, and share listings.
            </p>
            <button
              type="button"
              onClick={() => setNewChatModalOpen(true)}
              className="px-5 py-2.5 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Conversation</span>
            </button>
            <div className="flex items-center gap-2 pt-1 text-xs text-[#767676]">
              <Check className="w-3.5 h-3.5 text-[#1F5E45]" />
              <span>Real-time encrypted delivery via Afro Digitals</span>
            </div>
          </div>
        )}
      </main>

      {/* In-Page New Chat Studio Picker Modal */}
      {newChatModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start a new studio conversation"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setNewChatModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-5 py-4 border-b border-[#EFEFEF] flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#222222]">New Message</h2>
              <button
                type="button"
                onClick={() => setNewChatModalOpen(false)}
                aria-label="Close new message dialog"
                className="p-2 rounded-full hover:bg-[#F4F4F4] text-[#595959] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-[#F4F4F4]">
              <div className="flex items-center gap-2 bg-[#F1F1F2] rounded-full px-3.5 py-2">
                <Search className="w-4 h-4 text-[#767676] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={newChatSearch}
                  onChange={(e) => setNewChatSearch(e.target.value)}
                  placeholder="Find an Afro Digitals studio..."
                  className="flex-1 bg-transparent text-sm text-[#222222] placeholder:text-[#767676] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#F7F7F7]">
              {modalStudios.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#595959]">
                  No studios matched "{newChatSearch}".
                </div>
              ) : (
                modalStudios.map((studio) => {
                  const isOwnShop = Boolean(userUid && studio.ownerUid === userUid);
                  return (
                    <button
                      key={studio.id}
                      type="button"
                      onClick={() => openChatWithShop(studio)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden bg-[#222222] text-white flex items-center justify-center font-bold shrink-0">
                          {studio.avatarUrl ? (
                            <img
                              src={studio.avatarUrl}
                              alt={studio.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            studio.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#222222] truncate">
                            {studio.name} {isOwnShop ? '(Your Studio)' : ''}
                          </p>
                          <p className="text-xs text-[#595959] truncate">
                            @{studio.slug} · {studio.location}
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#FE2C55] text-white text-xs font-semibold shrink-0">
                        Chat
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
