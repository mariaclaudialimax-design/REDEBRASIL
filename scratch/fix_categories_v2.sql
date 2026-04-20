UPDATE products SET category = 'Bebês' WHERE category = 'Bebs';
UPDATE products SET category = 'Eletrônicos' WHERE category = 'Informática';
UPDATE products SET category = 'Esportes e Lazer' WHERE category = 'Pesca';

-- Normalizing some remaining minor case variations if any
UPDATE products SET category = 'Bebês' WHERE category = 'Bebes';
UPDATE products SET category = 'Eletrônicos' WHERE category = 'Eletronicos';
UPDATE products SET category = 'Moda e Acessórios' WHERE category = 'Moda e Acessorios';
UPDATE products SET category = 'Beleza e Saúde' WHERE category = 'Beleza e Saude';
UPDATE products SET category = 'Casa e Decoração' WHERE category = 'Casa e Decoracao';
