-- Seeding global settings from known env values
INSERT INTO settings (
    id, 
    meta_pixel_id, 
    meta_access_token, 
    ga_id, 
    gads_id, 
    shopee_app_id, 
    shopee_affiliate_id, 
    shopee_secret, 
    whatsapp_api_token, 
    whatsapp_instance_name,
    whatsapp_instance_id
) VALUES (
    'global',
    '804124369409157',
    'EAAL7aVTBqHsBRCv3RjGqvEe7FMQfesJam7tZBtYVwB6660cv8F69IODFEQWCETMEf09DJ7ZCw44ZCz1c2GfoKCPrIySXeXkcPXPOvdeGdZAE0ZCq9vvg7NbGqKS8Ur8uCBMcvaZA0DmU5uMk5M4t07ZAXCU1ctCK6i9N0r9cMZBFg5Wny10VYef4Cv5ZAhQrabpGIrwZDZD',
    'AW-18025431442',
    'AW-18025431442',
    '18386520108',
    '18386520108',
    'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH',
    'd7747ce88dd8558fa5f2423fbfc336c4',
    'Grupo 1',
    'Grupo 1'
)
ON CONFLICT(id) DO UPDATE SET
    meta_pixel_id = excluded.meta_pixel_id,
    meta_access_token = excluded.meta_access_token,
    ga_id = excluded.ga_id,
    gads_id = excluded.gads_id,
    shopee_app_id = excluded.shopee_app_id,
    shopee_affiliate_id = excluded.shopee_affiliate_id,
    shopee_secret = excluded.shopee_secret,
    whatsapp_api_token = excluded.whatsapp_api_token,
    whatsapp_instance_name = excluded.whatsapp_instance_name,
    whatsapp_instance_id = excluded.whatsapp_instance_id;
