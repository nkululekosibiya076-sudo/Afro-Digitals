import {
  CategoryName,
  Coupon,
  MessageThread,
  Order,
  Product,
  Review,
  Shop,
} from '../types/marketplace';

export const HERO_IMAGE_URL = '/src/assets/images/hero_afro_studio_1796142507041.jpg';

export const CATEGORIES: CategoryName[] = [
  'All',
  'Wall Art & Prints',
  'Procreate & Brushes',
  'Fonts & Branding',
  'Patterns & Textiles',
  '3D & Mockups',
  'Templates & UI',
  'Audio & Beats',
  'Digital Services',
  'Courses & Guides',
];

export interface CategoryShowcase {
  name: Exclude<CategoryName, 'All'>;
  subtitle: string;
}

export const CATEGORY_SHOWCASES: CategoryShowcase[] = [
  {
    name: 'Wall Art & Prints',
    subtitle: 'Gallery giclee & posters',
  },
  {
    name: 'Procreate & Brushes',
    subtitle: 'Brushes, palettes & stickers',
  },
  {
    name: 'Patterns & Textiles',
    subtitle: 'Seamless Adinkra & wax tiles',
  },
  {
    name: '3D & Mockups',
    subtitle: 'Packaging & Blender assets',
  },
  {
    name: 'Fonts & Branding',
    subtitle: 'Editorial serifs & brand kits',
  },
  {
    name: 'Templates & UI',
    subtitle: 'Interactive web & UI kits',
  },
  {
    name: 'Audio & Beats',
    subtitle: 'Highlife stems & soundscapes',
  },
  {
    name: 'Digital Services',
    subtitle: 'Custom design & commissions',
  },
  {
    name: 'Courses & Guides',
    subtitle: 'Workbooks, cohorts & portals',
  },
];

// Clean empty initial marketplace state ready for real shops and user-published products
export const INITIAL_SHOPS: Shop[] = [];
export const INITIAL_COUPONS: Coupon[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_REVIEWS: Review[] = [];
export const INITIAL_ORDERS: Order[] = [];
export const INITIAL_THREADS: MessageThread[] = [];
