SELECT name, platform, image_url, product_link FROM products WHERE category LIKE '%TV%' OR name LIKE '%TV%' OR name LIKE '%Notebook%' OR name LIKE '%Soundbar%' LIMIT 40;
