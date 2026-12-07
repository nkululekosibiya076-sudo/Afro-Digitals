import React from 'react';
import { AppView, CategoryName } from '../types/marketplace';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (cat: CategoryName) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onSelectCategory }) => {
  return (
    <footer className="mt-16">
      {/* Etsy-style Upper Indigo Brand Strip */}
      <div className="bg-[#23304A] text-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="font-display text-2xl font-semibold text-white">
              Afro Digitals
            </div>
            <p className="text-sm text-[#CBD5E1] leading-relaxed max-w-xs">
              An artisanal digital marketplace built for independent African and diaspora illustrators, type makers, 3D artists, and creative studios.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Shop</h4>
            <ul className="space-y-2 text-sm text-[#CBD5E1]">
              {(
                [
                  'Wall Art & Prints',
                  'Procreate & Brushes',
                  'Fonts & Branding',
                  'Templates & UI',
                  'Digital Services',
                  'Courses & Guides',
                ] as CategoryName[]
              ).map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat);
                      onNavigate({ type: 'explore' });
                    }}
                    className="hover:text-white hover:underline cursor-pointer"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Collect</h4>
            <ul className="space-y-2 text-sm text-[#CBD5E1]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'favorites' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Favorites &amp; Lists
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'orders', tab: 'purchases' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Purchases &amp; Downloads
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'messages' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Messages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'shops' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Explore Studios
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Sell</h4>
            <ul className="space-y-2 text-sm text-[#CBD5E1]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'sell' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Sell on Afro Digitals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'sell' })}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  Open Your Studio
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Etsy-style Bottom Legal Bar */}
      <div className="bg-[#182235] text-[#CBD5E1]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span>© 2026 Afro Digitals · Independent Digital Craft Marketplace</span>
          <span>Instant Digital Delivery · Built for Independent Creators</span>
        </div>
      </div>
    </footer>
  );
};
