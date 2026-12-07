import React from 'react';
import { BadgeCheck, Film, Heart, Images, Plus, Star } from 'lucide-react';
import { CurrencyCode, DeliverableType, Product, Shop } from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import { getEffectiveProductPrice, isStarSeller } from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';

interface ProductCardProps {
  product: Product;
  shop?: Shop;
  currency: CurrencyCode;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onOpenProduct: (productId: string) => void;
  onOpenShop: (shopId: string) => void;
  onQuickAdd: (product: Product) => void;
}

function getDeliverableLabel(type?: DeliverableType): string {
  if (type === 'external_link') return 'Link access';
  if (type === 'digital_service') return 'Digital service';
  return 'Instant download';
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  shop,
  currency,
  isFavorite,
  onToggleFavorite,
  onOpenProduct,
  onOpenShop,
  onQuickAdd,
}) => {
  const secondaryThumb = product.thumbnails?.[0];
  const photoCount = (product.imageUrl ? 1 : 0) + (product.thumbnails?.length ?? 0);
  const hasPreviewVideo = Boolean(product.previewVideoUrl);
  const effective = getEffectiveProductPrice(product, shop, { currency });
  const starSeller = isStarSeller(shop);

  return (
    <article className="group bg-white rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(34,34,34,0.08)] flex flex-col">
      <div className="relative aspect-[4/3] bg-[#F7F5F2] rounded-xl overflow-hidden border border-[#EAEAEA]">
        <button
          type="button"
          onClick={() => onOpenProduct(product.id)}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1641E] relative"
          aria-label={`View ${product.title}`}
        >
          <ArtworkPreview
            imageUrl={product.imageUrl}
            artworkTheme={product.artworkTheme}
            title={product.title}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {secondaryThumb && (
            <img
              src={secondaryThumb}
              alt={`${product.title} preview`}
              referrerPolicy="no-referrer"
              className="hidden sm:block absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            />
          )}
        </button>

        {(photoCount > 1 || hasPreviewVideo) && (
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 pointer-events-none">
            {hasPreviewVideo && (
              <span
                aria-label="Includes preview video"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/65 text-white text-[11px] font-medium"
              >
                <Film className="w-3 h-3 text-[#F1641E]" />
                <span>Video</span>
              </span>
            )}
            {photoCount > 1 && (
              <span
                aria-label={`${photoCount} gallery photos`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/55 text-white text-[11px] font-medium"
              >
                <Images className="w-3 h-3" />
                <span className="tabular-nums">{photoCount}</span>
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          aria-label={isFavorite ? `Remove ${product.title} from favorites` : `Save ${product.title} to favorites`}
          className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm border border-black/10 ${
            isFavorite
              ? 'bg-white text-[#F1641E]'
              : 'bg-white/95 text-[#222222] opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:scale-105'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#F1641E]' : ''}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickAdd(product);
          }}
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-[#222222] border border-[#222222]/15 text-xs font-semibold opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-[#222222] hover:text-white cursor-pointer whitespace-nowrap shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add to Bag</span>
        </button>
      </div>

      <div className="pt-2.5 pb-1 px-0.5 flex-1 flex flex-col justify-between gap-1">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onOpenProduct(product.id)}
            className="text-left block w-full cursor-pointer"
          >
            <h3 className="text-[14px] font-medium text-[#222222] leading-snug line-clamp-1 group-hover:underline">
              {product.title}
            </h3>
          </button>

          <div className="flex items-center gap-1.5 text-xs text-[#595959] min-w-0">
            <span className="inline-flex items-center gap-0.5 tabular-nums text-[#222222] font-semibold shrink-0">
              {product.rating.toFixed(1)}
              <Star className="w-3 h-3 fill-[#222222] text-[#222222]" />
            </span>
            <span className="tabular-nums shrink-0">({product.reviewCount})</span>
            <span className="shrink-0">·</span>
            <button
              type="button"
              onClick={() => shop && onOpenShop(shop.id)}
              className="hover:underline truncate text-left cursor-pointer inline-flex items-center gap-1 min-w-0"
            >
              {starSeller && (
                <BadgeCheck
                  aria-label="Star Seller"
                  className="w-3.5 h-3.5 text-[#6F42C1] shrink-0"
                />
              )}
              <span className="truncate">{shop ? shop.name : 'Studio'}</span>
            </button>
          </div>
        </div>

        <div className="pt-0.5 flex flex-wrap items-baseline gap-2">
          <span className="text-[15px] font-bold text-[#222222] tabular-nums">
            {formatCurrency(effective.unitPrice, currency)}
          </span>
          {effective.hasSale && effective.originalUnitPrice && (
            <>
              <span className="text-xs text-[#595959] line-through tabular-nums">
                {formatCurrency(effective.originalUnitPrice, currency)}
              </span>
              <span className="text-[11px] font-semibold text-[#1F5E45] tabular-nums">
                ({effective.discountPercent}% off)
              </span>
            </>
          )}
          <span className="text-[11px] font-medium text-[#1F5E45]">
            {getDeliverableLabel(product.deliverableType)}
          </span>
          {product.bestseller && (
            <span className="text-[11px] font-semibold text-[#D9531E]">
              · Bestseller
            </span>
          )}
        </div>
      </div>
    </article>
  );
};

