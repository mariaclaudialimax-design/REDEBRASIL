-- Reset generic products to fallback
UPDATE products 
SET quality_tier = 'fallback' 
WHERE (name LIKE '%Suporte%' 
   OR name LIKE '%Capa%' 
   OR name LIKE '%Pelicula%' 
   OR name LIKE '%Cabo%' 
   OR name LIKE '%Carregador%'
   OR name LIKE '%Mangueira%'
   OR name LIKE '%Sal Marinho%'
   OR name LIKE '%Regata%'
   OR name LIKE '%Escova%')
  AND quality_tier = 'premium';

-- Re-apply premium only to famous brands
UPDATE products 
SET quality_tier = 'premium' 
WHERE (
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
    name LIKE '%Sony%' OR
    name LIKE '%Nike%' OR
    name LIKE '%Adidas%'
  )
  AND quality_tier <> 'premium';
