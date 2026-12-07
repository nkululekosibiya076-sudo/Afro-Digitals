import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  HardDriveDownload,
  Link2,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppView,
  CurrencyCode,
  MessageThread,
  Order,
  OrderFulfillmentStatus,
  OrderItem,
  Product,
  Shop,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import {
  downloadDigitalOrderItem,
  downloadOrderLicenseCertificate,
} from '../utils/downloadAsset';
import {
  buildVaultEntryKey,
  listOfflineVaultEntries,
  OfflineVaultEntry,
  openOfflineVaultEntry,
  removeOfflineVaultEntry,
  saveOrderCertificateOffline,
  saveOrderItemOffline,
} from '../utils/offlineVault';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';

function getFulfillmentLabel(status?: OrderFulfillmentStatus): {
  label: string;
  toneClass: string;
} {
  if (status === 'delivered') {
    return { label: 'Delivered & finalized', toneClass: 'text-[#1F5E45]' };
  }
  if (status === 'proof_submitted') {
    return { label: 'Proof ready for your approval', toneClass: 'text-[#6F42C1]' };
  }
  if (status === 'in_progress') {
    return { label: 'Studio in progress', toneClass: 'text-[#F1641E]' };
  }
  if (status === 'pending_brief') {
    return { label: 'Awaiting studio kickoff', toneClass: 'text-[#F1641E]' };
  }
  return { label: 'Instant delivery ready', toneClass: 'text-[#1F5E45]' };
}

function safeHttpsUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface OrdersAndMessagesViewProps {
  initialTab?: 'purchases' | 'messages';
  orders: Order[];
  products?: Product[];
  threads: MessageThread[];
  shops: Shop[];
  currency: CurrencyCode;
  isAuthenticated: boolean;
  userUid?: string;
  onSignIn: () => void;
  onSendMessage: (threadId: string, text: string) => void;
  onMarkThreadRead: (threadId: string) => void;
  onRespondToProof?: (
    orderId: string,
    decision: 'approve' | 'revision',
    revisionNote?: string
  ) => Promise<void> | void;
  onResolveLatestAsset?: (productId: string) => Promise<{
    deliverableUrl?: string;
    deliverableFileUrl?: string;
    deliverableFileName?: string;
  } | null>;
  onNavigate: (view: AppView) => void;
}

export const OrdersAndMessagesView: React.FC<OrdersAndMessagesViewProps> = ({
  initialTab = 'purchases',
  orders,
  products = [],
  threads,
  shops,
  currency,
  isAuthenticated,
  userUid,
  onSignIn,
  onSendMessage,
  onMarkThreadRead,
  onRespondToProof,
  onResolveLatestAsset,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'purchases' | 'messages'>(initialTab);
  const [orderFilter, setOrderFilter] = useState<'all' | 'downloads' | 'proofs'>('all');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(threads[0]?.id ?? '');
  const [replyDraft, setReplyDraft] = useState('');

  // Proof & Revision state
  const [revisionOpenId, setRevisionOpenId] = useState<string | null>(null);
  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({});
  const [submittingProofId, setSubmittingProofId] = useState<string | null>(null);

  // Offline Vault & Download status
  const [vaultEntries, setVaultEntries] = useState<OfflineVaultEntry[]>(() =>
    listOfflineVaultEntries()
  );
  const [busyOfflineKey, setBusyOfflineKey] = useState<string | null>(null);
  const [batchCaching, setBatchCaching] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const refreshVault = () => {
    setVaultEntries(listOfflineVaultEntries());
  };

  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const savedKeySet = new Set(vaultEntries.map((e) => e.key));

  const activeThread =
    threads.find((t) => t.id === selectedThreadId) ?? threads[0] ?? null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyDraft.trim()) return;
    onSendMessage(activeThread.id, replyDraft.trim());
    setReplyDraft('');
  };

  const resolveAndDownloadItem = async (
    order: Order,
    item: OrderItem,
    useLatestVersion: boolean
  ) => {
    setActionError(null);
    try {
      let fileUrl = item.deliverableFileUrl;
      let fileName = item.deliverableFileName;
      let resolvedLink = item.deliverableUrl;

      if ((useLatestVersion || (!fileUrl && !resolvedLink)) && onResolveLatestAsset) {
        const latest = await onResolveLatestAsset(item.productId);
        if (latest) {
          fileUrl = latest.deliverableFileUrl || fileUrl;
          fileName = latest.deliverableFileName || fileName;
          resolvedLink = latest.deliverableUrl || resolvedLink;
        }
      }

      if (!fileUrl && resolvedLink && safeHttpsUrl(resolvedLink)) {
        window.open(resolvedLink, '_blank', 'noopener,noreferrer');
        return;
      }

      await downloadDigitalOrderItem(
        item,
        order.orderNumber,
        fileUrl,
        fileName,
        order.id
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to download digital asset.');
    }
  };

  const handleSaveItemOffline = async (
    order: Order,
    item: OrderItem,
    useLatestVersion: boolean
  ) => {
    const key = buildVaultEntryKey(order.id, item.productId);
    setBusyOfflineKey(key);
    setActionError(null);
    try {
      let fileUrl = item.deliverableFileUrl;
      let fileName = item.deliverableFileName;
      if ((useLatestVersion || !fileUrl) && onResolveLatestAsset) {
        const latest = await onResolveLatestAsset(item.productId);
        if (latest?.deliverableFileUrl) {
          fileUrl = latest.deliverableFileUrl;
          fileName = latest.deliverableFileName || fileName;
        }
      }
      await saveOrderItemOffline(order, item, {
        overrideFileUrl: fileUrl,
        overrideFileName: fileName,
      });
      refreshVault();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not store item in Offline Vault.'
      );
    } finally {
      setBusyOfflineKey(null);
    }
  };

  const handleSaveCertOffline = async (order: Order) => {
    const key = buildVaultEntryKey(order.id, 'certificate');
    setBusyOfflineKey(key);
    setActionError(null);
    try {
      await saveOrderCertificateOffline(order);
      refreshVault();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not store license receipt offline.'
      );
    } finally {
      setBusyOfflineKey(null);
    }
  };

  const handleSaveAllOffline = async () => {
    if (orders.length === 0 || batchCaching) return;
    setBatchCaching(true);
    setActionError(null);
    try {
      for (const order of orders) {
        const certKey = buildVaultEntryKey(order.id, 'certificate');
        if (!savedKeySet.has(certKey)) {
          await saveOrderCertificateOffline(order);
        }
        for (const item of order.items) {
          const itemKey = buildVaultEntryKey(order.id, item.productId);
          if (!savedKeySet.has(itemKey)) {
            await saveOrderItemOffline(order, item);
          }
        }
      }
      refreshVault();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to back up some purchases offline.'
      );
    } finally {
      setBatchCaching(false);
    }
  };

  const filteredOrders = orders.filter((order) => {
    if (orderFilter === 'proofs') {
      return (
        order.fulfillmentStatus === 'proof_submitted' ||
        order.fulfillmentStatus === 'pending_brief' ||
        order.fulfillmentStatus === 'in_progress'
      );
    }
    if (orderFilter === 'downloads') {
      return !order.fulfillmentStatus || order.fulfillmentStatus === 'delivered';
    }
    return true;
  });

  const handleProofAction = async (
    orderId: string,
    decision: 'approve' | 'revision'
  ) => {
    if (!onRespondToProof) return;
    const note = (revisionNotes[orderId] ?? '').trim();
    if (decision === 'revision' && note.length < 3) {
      setActionError('Please enter a brief revision note for the studio.');
      return;
    }
    setSubmittingProofId(orderId);
    setActionError(null);
    try {
      await onRespondToProof(orderId, decision, note || undefined);
      setRevisionOpenId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not submit proof response.');
    } finally {
      setSubmittingProofId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-12">
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-5">
          <BrandLogo size="xl" className="mx-auto rounded-[18px] shadow-sm" />
          <h1 className="font-display text-2xl font-semibold text-[#222222]">
            Sign in to view Purchases &amp; Messages
          </h1>
          <p className="text-sm text-[#595959] max-w-md mx-auto">
            Access your instant digital downloads, resource links, proof approvals, offline vault, and direct buyer-studio conversations.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
          >
            <BrandLogo size="sm" className="rounded-md ring-1 ring-white/40" />
            <span>Sign in to Afro Digitals</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E5E5] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#222222]">
            Purchases, Downloads &amp; Messages
          </h1>
          <p className="text-sm text-[#595959] mt-1">
            Access signed digital downloads, offline copies, commission proofs, and studio conversations anytime
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('purchases')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'purchases'
                ? 'bg-[#222222] text-white'
                : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
            }`}
          >
            <PackageCheck className="w-4 h-4" />
            <span>Purchases ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'messages' })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Messages ({threads.length})</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'purchases' && (
        <div className="space-y-6">
          {/* Clean Offline Downloads Vault (visible only when user cached offline files) */}
          {vaultEntries.length > 0 && (
            <section className="bg-[#FAF8F5] border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDriveDownload className="w-4 h-4 text-[#1F5E45]" />
                  <h2 className="text-sm font-semibold text-[#222222]">
                    Offline Downloads Vault ({vaultEntries.length})
                  </h2>
                </div>
                <span className="text-xs text-[#595959]">
                  Available on this device even without internet
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {vaultEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="bg-white border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#222222] truncate">
                        {entry.title}
                      </p>
                      <p className="text-[11px] text-[#595959] truncate tabular-nums">
                        {entry.fileName} · {(entry.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void openOfflineVaultEntry(entry).catch((err) =>
                            setActionError(err instanceof Error ? err.message : 'Unable to open offline file.')
                          )
                        }
                        className="px-2.5 py-1.5 rounded-full bg-[#1F5E45] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.title} from offline vault`}
                        onClick={async () => {
                          await removeOfflineVaultEntry(entry.key);
                          refreshVault();
                        }}
                        className="p-1.5 text-[#595959] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {orders.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['all', `All orders (${orders.length})`],
                    ['downloads', 'Ready & Delivered'],
                    ['proofs', 'Proofs & Custom'],
                  ] as const
                ).map(([filterKey, filterLabel]) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setOrderFilter(filterKey)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      orderFilter === filterKey
                        ? 'bg-[#222222] text-white'
                        : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
                    }`}
                  >
                    {filterLabel}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={batchCaching}
                onClick={handleSaveAllOffline}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#1F5E45]/40 bg-[#1F5E45]/10 hover:bg-[#1F5E45]/15 text-xs font-semibold text-[#1F5E45] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                <span>{batchCaching ? 'Backing up...' : 'Save All Purchases Offline'}</span>
              </button>
            </div>
          )}

          {orders.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-3">
              <p className="font-display text-xl font-semibold text-[#222222]">
                No digital purchases yet
              </p>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'explore' })}
                className="px-6 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer"
              >
                Explore Marketplace
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#222222]">
                No orders in this filter
              </p>
              <button
                type="button"
                onClick={() => setOrderFilter('all')}
                className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
              >
                Show all orders
              </button>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const fulfillment = getFulfillmentLabel(order.fulfillmentStatus);
              const certKey = buildVaultEntryKey(order.id, 'certificate');
              const isCertOffline = savedKeySet.has(certKey);
              const isBuyer = !userUid || order.buyerUid === userUid;

              return (
                <section
                  key={order.id}
                  className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden"
                >
                  <div className="px-6 py-4 bg-[#FAFAFA] border-b border-[#EFEFEF] flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-[#595959]">
                      <span>
                        Order <strong className="font-mono text-[#222222]">{order.orderNumber}</strong>
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">Placed {order.createdAt}</span>
                      <span>·</span>
                      <span>{order.paymentProvider}</span>
                      <span>·</span>
                      <span className={`font-semibold ${fulfillment.toneClass}`}>
                        {fulfillment.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => downloadOrderLicenseCertificate(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] whitespace-nowrap cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-[#1F5E45]" />
                        <span>License &amp; Receipt</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyOfflineKey === certKey}
                        onClick={() => handleSaveCertOffline(order)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          isCertOffline
                            ? 'border-[#1F5E45]/40 bg-[#1F5E45]/10 text-[#1F5E45]'
                            : 'border-[#D4D4D4] bg-white hover:border-[#222222] text-[#222222]'
                        }`}
                      >
                        {isCertOffline ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <HardDriveDownload className="w-3.5 h-3.5 text-[#595959]" />
                        )}
                        <span>
                          {busyOfflineKey === certKey
                            ? 'Saving...'
                            : isCertOffline
                            ? 'Saved Offline'
                            : 'Save Offline'}
                        </span>
                      </button>
                      <span className="text-sm font-semibold text-[#222222] tabular-nums">
                        Total {formatCurrency(order.total, order.currency || currency)}
                      </span>
                    </div>
                  </div>

                  {/* Commission Watermarked Proof Approval Card */}
                  {order.fulfillmentStatus === 'proof_submitted' && (
                    <div className="px-6 py-4 bg-[#F7F4FC] border-b border-[#E7DDF7] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          {order.proofImageUrl && (
                            <img
                              src={order.proofImageUrl}
                              alt={`Commission proof for ${order.orderNumber}`}
                              className="w-20 h-20 rounded-xl object-cover border border-[#D8C8F2] shrink-0 bg-white"
                            />
                          )}
                          <div className="space-y-1 text-xs">
                            <p className="font-semibold text-[#6F42C1] text-sm">
                              Watermarked Proof Ready for Review
                            </p>
                            <p className="text-[#4A4A4A] leading-relaxed">
                              {order.proofNote ||
                                'The studio shared a preview proof for your commission. Approve to finalize or request adjustments.'}
                            </p>
                          </div>
                        </div>

                        {isBuyer && onRespondToProof && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={submittingProofId === order.id}
                              onClick={() => handleProofAction(order.id, 'approve')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1F5E45] hover:bg-[#174835] text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Final Work</span>
                            </button>
                            <button
                              type="button"
                              disabled={submittingProofId === order.id}
                              onClick={() =>
                                setRevisionOpenId((prev) => (prev === order.id ? null : order.id))
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] whitespace-nowrap cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Request Revision</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {revisionOpenId === order.id && (
                        <div className="pt-2 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={500}
                            value={revisionNotes[order.id] ?? ''}
                            onChange={(e) =>
                              setRevisionNotes((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="Describe the adjustment you would like (colors, text, spacing)..."
                            className="flex-1 px-3.5 py-2 rounded-full border border-[#D4D4D4] bg-white text-xs focus:outline-none focus:border-[#222222]"
                          />
                          <button
                            type="button"
                            disabled={submittingProofId === order.id}
                            onClick={() => handleProofAction(order.id, 'revision')}
                            className="px-4 py-2 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            Send Revision Note
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {order.revisionRequestNote && order.fulfillmentStatus === 'in_progress' && (
                    <div className="px-6 py-2.5 bg-[#FFF9F4] border-b border-[#F2DFD0] text-xs text-[#4A4A4A]">
                      <strong className="text-[#222222]">Revision requested:</strong>{' '}
                      {order.revisionRequestNote}
                    </div>
                  )}

                  {(order.deliveredFileUrl || order.deliveredNote) && (
                    <div className="px-6 py-3.5 bg-[#FAF3E8] border-b border-[#EFE4D4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5 text-xs">
                        <p className="font-semibold text-[#1F5E45]">
                          Studio Custom Delivery Package
                        </p>
                        {order.deliveredNote && (
                          <p className="text-[#4A4A4A]">{order.deliveredNote}</p>
                        )}
                      </div>
                      {order.deliveredFileUrl && order.items[0] && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadDigitalOrderItem(
                              order.items[0],
                              order.orderNumber,
                              order.deliveredFileUrl,
                              order.deliveredFileName,
                              order.id
                            ).catch((err) =>
                              setActionError(
                                err instanceof Error ? err.message : 'Unable to download delivery file.'
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1F5E45] hover:bg-[#174835] text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            Download {order.deliveredFileName || 'Delivered Package'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="p-6 space-y-4">
                    {order.items.map((item, idx) => {
                      const verifiedLink = safeHttpsUrl(item.deliverableUrl);
                      const liveProduct = productMap.get(item.productId);
                      const purchasedVer = item.assetVersionAtPurchase ?? 1;
                      const liveVer = liveProduct?.assetVersion ?? 1;
                      const hasNewerVersion = Boolean(liveProduct && liveVer > purchasedVer);
                      const itemOfflineKey = buildVaultEntryKey(order.id, item.productId);
                      const isItemOffline = savedKeySet.has(itemOfflineKey);

                      const variationLine =
                        item.selectedVariations && Object.keys(item.selectedVariations).length > 0
                          ? Object.entries(item.selectedVariations)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(' · ')
                          : '';
                      return (
                        <div
                          key={`${order.id}-${item.productId}-${idx}`}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F4F4F4] last:border-b-0 last:pb-0"
                        >
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => onNavigate({ type: 'product', productId: item.productId })}
                              className="w-20 h-16 rounded-lg overflow-hidden bg-[#F7F5F2] border border-[#E5E5E5] shrink-0 cursor-pointer"
                            >
                              <ArtworkPreview
                                imageUrl={item.imageUrl}
                                artworkTheme={item.artworkTheme}
                                title={item.title}
                              />
                            </button>
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onNavigate({ type: 'product', productId: item.productId })}
                                  className="text-sm font-semibold text-[#222222] hover:text-[#F1641E] text-left cursor-pointer"
                                >
                                  {item.title}
                                </button>
                                {hasNewerVersion && (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F5E45]">
                                    <Sparkles className="w-3 h-3" />
                                    <span>Updated v{liveVer} ready</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#595959]">
                                Studio: {item.shopName} · {item.license} License · {item.fileFormats.join(', ')}
                                {variationLine ? ` · ${variationLine}` : ''}
                                {item.personalization ? ` · Brief: "${item.personalization}"` : ''}
                              </p>
                              {item.serviceTurnaround && (
                                <p className="text-xs text-[#1F5E45] font-medium">
                                  Service turnaround: {item.serviceTurnaround}
                                </p>
                              )}
                              {item.deliverableNote && (
                                <p className="text-xs text-[#4A4A4A]">{item.deliverableNote}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onNavigate({ type: 'product', productId: item.productId })}
                              className="px-3.5 py-2 rounded-full border border-[#D4D4D4] text-xs font-semibold text-[#222222] hover:border-[#222222] whitespace-nowrap cursor-pointer"
                            >
                              Write Review
                            </button>
                            <button
                              type="button"
                              disabled={busyOfflineKey === itemOfflineKey}
                              onClick={() =>
                                handleSaveItemOffline(order, item, hasNewerVersion)
                              }
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                                isItemOffline
                                  ? 'border-[#1F5E45]/40 bg-[#1F5E45]/10 text-[#1F5E45]'
                                  : 'border-[#D4D4D4] text-[#222222] hover:border-[#222222]'
                              }`}
                            >
                              {isItemOffline ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <HardDriveDownload className="w-3.5 h-3.5 text-[#595959]" />
                              )}
                              <span>
                                {busyOfflineKey === itemOfflineKey
                                  ? 'Caching...'
                                  : isItemOffline
                                  ? 'Saved Offline'
                                  : 'Save Offline'}
                              </span>
                            </button>
                            {verifiedLink && (
                              <a
                                href={verifiedLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>Open Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void resolveAndDownloadItem(order, item, hasNewerVersion)
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1F5E45] hover:bg-[#174835] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {hasNewerVersion
                                  ? `Download v${liveVer}`
                                  : item.deliverableFileName
                                  ? `Download ${item.deliverableFileName}`
                                  : item.deliverableType === 'file_download' || !item.deliverableType
                                  ? 'Download'
                                  : 'Receipt'}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden min-h-[460px]">
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E5E5E5] divide-y divide-[#EFEFEF]">
            {threads.length === 0 ? (
              <div className="p-6 text-xs text-[#595959]">
                No studio conversations started yet.
              </div>
            ) : (
              threads.map((thread) => {
                const shop = shopMap.get(thread.shopId);
                const isSelected = activeThread?.id === thread.id;
                const lastText =
                  thread.messages[thread.messages.length - 1]?.text ?? thread.lastMessage;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => {
                      setSelectedThreadId(thread.id);
                      if (thread.unread) onMarkThreadRead(thread.id);
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#FAFAFA]' : 'hover:bg-[#F7F7F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#222222]">
                        {shop?.name ?? 'Studio'}
                      </span>
                      {thread.unread && (
                        <span className="text-[11px] font-semibold text-[#F1641E]">Unread</span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[#4A4A4A] truncate mt-0.5">
                      {thread.subject}
                    </p>
                    {lastText && (
                      <p className="text-xs text-[#595959] truncate mt-1">{lastText}</p>
                    )}
                  </button>
                );
              })
            )}
          </aside>

          <div className="lg:col-span-8 flex flex-col justify-between p-5">
            {activeThread ? (
              <>
                <div className="border-b border-[#EFEFEF] pb-3 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#222222]">
                      {shopMap.get(activeThread.shopId)?.name ?? 'Creative Studio'}
                    </h2>
                    <p className="text-xs text-[#595959]">{activeThread.subject}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ type: 'shop', shopId: activeThread.shopId })
                    }
                    className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                  >
                    Visit Shop
                  </button>
                </div>

                <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-80">
                  {activeThread.messages.map((m) => {
                    const isMine = userUid ? m.senderUid === userUid : m.sender === 'buyer';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[82%] ${
                          isMine ? 'ml-auto items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isMine
                              ? 'bg-[#222222] text-white'
                              : 'bg-[#F4F4F4] text-[#222222]'
                          }`}
                        >
                          {m.text}
                        </div>
                        <span className="text-[11px] text-[#767676] mt-1">{m.timestamp}</span>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSend} className="pt-3 border-t border-[#EFEFEF] flex gap-2.5">
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 px-4 py-2.5 rounded-full border border-[#D4D4D4] bg-[#FAFAFA] text-sm focus:outline-none focus:border-[#222222]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <p className="text-sm text-[#595959] m-auto">
                Select a conversation or message any studio from their shop page.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
