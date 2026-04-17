export interface Product {
  id: string;
  name: string;
  slug: string;
  short_url?: string;
  image_url: string;
  price: number;
  old_price: number;
  description: string;
  bullet_points: string[];
  affiliate_url: string;
  product_link?: string;
  platform: string;
  category?: string;
  whatsapp_notify?: boolean; // Flag to trigger WA broadcast
  coupon_code?: string; // Optional coupon code for the product
  source_network?: string;
  seo_title?: string;
  seo_description?: string;
  seo_template_version?: string;
  seo_priority_score?: number;
  seo_updated_at?: string;
  awin_advertiser_id?: number;
  awin_product_id?: string;
  awin_merchant_product_id?: string;
  awin_destination_url?: string;
  awin_tracking_url?: string;
  awin_currency?: string;
  created_at: string;
}

export interface TrackingEvent {
  id: string;
  product_id: string;
  event_type: 'view' | 'click';
  gclid?: string;
  fbp?: string;
  fbc?: string;
  user_agent?: string;
  ip?: string;
  created_at: string;
}

export interface Settings {
  id: string;
  meta_pixel_id: string;
  meta_access_token?: string;
  meta_test_event_code?: string;
  ga_id: string;
  ga_api_secret?: string;
  gads_id: string;
  gads_label: string;
}

export interface Coupon {
  id: string;
  title: string;
  code: string;
  description?: string;
  discount_value?: string;
  store?: string;
  platform: string;
  affiliate_url: string;
  source_network?: string;
  awin_advertiser_id?: number;
  awin_promotion_id?: string;
  awin_destination_url?: string;
  awin_tracking_url?: string;
  awin_type?: string;
  awin_exclusive?: boolean;
  awin_attributable?: boolean;
  expiry_date?: string;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name?: string;
  username?: string;
  email?: string;
  avatar_url?: string;
  role: 'admin' | 'editor' | 'user';
  updated_at: string;
}

export interface Banner {
  id: string;
  title: string;
  image_url: string;
  image_mobile_url?: string;
  target_url?: string;
  position: 'home_top' | 'hero_feature' | 'feed_inline' | 'sidebar' | 'mobile_bottom';
  active: boolean;
  order_index: number;
  created_at: string;
}

