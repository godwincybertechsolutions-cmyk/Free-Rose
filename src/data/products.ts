import type { Product } from '../types/brand';
import heroEditorialImage from '../assets/images/hero_free_rose_editorial_1794300250633.jpg';
import productWanisaJacket from '../assets/images/product_wanisa_denim_jacket_1794300250972.jpg';
import productMashujaaJersey from '../assets/images/product_mashujaa_jersey_1794300252517.jpg';
import productCanvasArt from '../assets/images/product_canvas_painting_art_1794300251660.jpg';
import {
  CATALOG_PRODUCTS,
  CATEGORIES_DATA,
  COLLECTIONS_DATA,
  SIZING_GUIDE_DATA,
  type ProductImageKey,
} from './catalog';

export const HERO_EDITORIAL_IMAGE = heroEditorialImage;
export const PRODUCT_WANISA_JACKET = productWanisaJacket;
export const PRODUCT_MASHUJAA_JERSEY = productMashujaaJersey;
export const PRODUCT_CANVAS_ART = productCanvasArt;

const IMAGE_MAP: Record<ProductImageKey, string> = {
  hero: HERO_EDITORIAL_IMAGE,
  'wanisa-jacket': PRODUCT_WANISA_JACKET,
  'mashujaa-jersey': PRODUCT_MASHUJAA_JERSEY,
  'canvas-art': PRODUCT_CANVAS_ART,
};

export { COLLECTIONS_DATA, CATEGORIES_DATA, SIZING_GUIDE_DATA };

export const PRODUCTS_CATALOG: Product[] = CATALOG_PRODUCTS.map(({ imageKey, ...product }) => ({
  ...product,
  image: IMAGE_MAP[imageKey],
}));
