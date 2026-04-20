SELECT id, name, affiliate_url, image_url 
FROM products 
WHERE name LIKE '%Samsung Galaxy Book4 Pro%' 
   OR name LIKE '%Samsung Galaxy Book2%' 
   OR name LIKE '%HW-Q600F%' 
   OR name LIKE '%HW-Q930F%' 
   OR name LIKE '%HW-Q800F%' 
   OR name LIKE '%OLED 4K S85F%' 
   OR name LIKE '%QLED ULTRA 4K QEF1%' 
   OR name LIKE '%U8500F%' 
   OR name LIKE '%U8100F%' 
LIMIT 20;
