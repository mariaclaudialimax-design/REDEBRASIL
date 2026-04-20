-- Tagging famous brands in electronics as premium
UPDATE products 
SET quality_tier = 'premium' 
WHERE category = 'Eletrônicos' 
  AND (
    name LIKE '%Samsung%' OR 
    name LIKE '%Apple%' OR 
    name LIKE '%iPhone%' OR 
    name LIKE '%iPad%' OR 
    name LIKE '%MacBook%' OR 
    name LIKE '%Motorola%' OR 
    name LIKE '%LG%' OR 
    name LIKE '%Xiaomi%' OR 
    name LIKE '%Acer%' OR 
    name LIKE '%Dell%' OR 
    name LIKE '%HP%' OR 
    name LIKE '%Lenovo%' OR 
    name LIKE '%JBL%' OR 
    name LIKE '%Philips%' OR 
    name LIKE '%Sony%'
  )
  AND quality_tier <> 'premium';

-- Downgrading 'Suporte' and generic accessories if they are not from a big brand
UPDATE products 
SET quality_tier = 'fallback' 
WHERE (name LIKE '%Suporte%' OR name LIKE '%Capa%' OR name LIKE '%Pelicula%')
  AND quality_tier = 'premium'
  AND NOT (name LIKE '%Samsung%' OR name LIKE '%Apple%' OR name LIKE '%iPhone%');
