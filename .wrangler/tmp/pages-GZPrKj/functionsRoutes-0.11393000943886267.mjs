import { onRequestGet as __api_auth_callback_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\auth\\callback.js"
import { onRequestGet as __api_banners_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\banners.js"
import { onRequestGet as __api_catalog_xml_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\catalog.xml.js"
import { onRequestPost as __api_create_user_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\create-user.js"
import { onRequestPost as __api_meta_exchange_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\meta-exchange.js"
import { onRequestGet as __api_platforms_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\platforms.js"
import { onRequestGet as __api_products_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\products.js"
import { onRequestGet as __api_redirect_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\redirect.js"
import { onRequestGet as __api_rehost_images_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\rehost-images.js"
import { onRequestPost as __api_save_banner_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\save-banner.js"
import { onRequestPost as __api_save_product_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\save-product.js"
import { onRequestPost as __api_shopee_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\shopee.js"
import { onRequestPost as __api_shopee_auto_miner_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\shopee-auto-miner.js"
import { onRequestPost as __api_shopee_reconcile_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\shopee-reconcile.js"
import { onRequestPost as __api_track_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\track.js"
import { onRequestPost as __api_update_user_js_onRequestPost } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\api\\update-user.js"
import { onRequestGet as __r__id__js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\r\\[id].js"
import { onRequestGet as __sitemap_xml_js_onRequestGet } from "C:\\Users\\Henrique\\Desktop\\redebrasil\\functions\\sitemap.xml.js"

export const routes = [
    {
      routePath: "/api/auth/callback",
      mountPath: "/api/auth",
      method: "GET",
      middlewares: [],
      modules: [__api_auth_callback_js_onRequestGet],
    },
  {
      routePath: "/api/banners",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_banners_js_onRequestGet],
    },
  {
      routePath: "/api/catalog.xml",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_catalog_xml_js_onRequestGet],
    },
  {
      routePath: "/api/create-user",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_create_user_js_onRequestPost],
    },
  {
      routePath: "/api/meta-exchange",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_meta_exchange_js_onRequestPost],
    },
  {
      routePath: "/api/platforms",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_platforms_js_onRequestGet],
    },
  {
      routePath: "/api/products",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_products_js_onRequestGet],
    },
  {
      routePath: "/api/redirect",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_redirect_js_onRequestGet],
    },
  {
      routePath: "/api/rehost-images",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_rehost_images_js_onRequestGet],
    },
  {
      routePath: "/api/save-banner",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_save_banner_js_onRequestPost],
    },
  {
      routePath: "/api/save-product",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_save_product_js_onRequestPost],
    },
  {
      routePath: "/api/shopee",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_shopee_js_onRequestPost],
    },
  {
      routePath: "/api/shopee-auto-miner",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_shopee_auto_miner_js_onRequestPost],
    },
  {
      routePath: "/api/shopee-reconcile",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_shopee_reconcile_js_onRequestPost],
    },
  {
      routePath: "/api/track",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_track_js_onRequestPost],
    },
  {
      routePath: "/api/update-user",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_update_user_js_onRequestPost],
    },
  {
      routePath: "/r/:id",
      mountPath: "/r",
      method: "GET",
      middlewares: [],
      modules: [__r__id__js_onRequestGet],
    },
  {
      routePath: "/sitemap.xml",
      mountPath: "/",
      method: "GET",
      middlewares: [],
      modules: [__sitemap_xml_js_onRequestGet],
    },
  ]