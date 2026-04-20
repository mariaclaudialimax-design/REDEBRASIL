-- Normalizing Electronics
UPDATE products SET category = 'Eletrônicos' WHERE category IN ('Eletronicos', 'Eletrônicos', 'Eletrnicos', 'EletrÃ´nicos');
UPDATE products SET category = 'Eletrônicos' WHERE category LIKE 'Eletr%';

-- Normalizing Home & Decor
UPDATE products SET category = 'Casa e Decoração' WHERE category IN ('Casa e Decoracao', 'Casa e Decorao', 'Casa e Decorao', 'Casa e DecoraÃ§Ã£o', 'Casa e Decora??o');
UPDATE products SET category = 'Casa e Decoração' WHERE category LIKE 'Casa e Dec%';

-- Normalizing Fashion
UPDATE products SET category = 'Moda e Acessórios' WHERE category IN ('Moda e Acessorios', 'Moda e Acessrios', 'Moda e Acessrios', 'Moda e AcessÃ³rios', 'Moda e Acess?rios');
UPDATE products SET category = 'Moda e Acessórios' WHERE category LIKE 'Moda e Ac%';

-- Normalizing Beauty & Health
UPDATE products SET category = 'Beleza e Saúde' WHERE category IN ('Beleza e Saude', 'Beleza e Sade', 'Beleza e Sade', 'Beleza e SaÃºde', 'Beleza e Sa?de');
UPDATE products SET category = 'Beleza e Saúde' WHERE category LIKE 'Beleza e Sa%';

-- Normalizing Babies
UPDATE products SET category = 'Bebês' WHERE category IN ('Bebes', 'Bebs', 'Bebs', 'BebÃªs', 'Beb?s');
-- Not using LIKE 'Beb%' to avoid matching 'Bebidas'

-- Normalizing Foods & Drinks
UPDATE products SET category = 'Alimentos e Bebidas' WHERE category LIKE 'Alimentos%';

-- Checking for duplicates again after normalization is a good idea.
