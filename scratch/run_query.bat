npx wrangler d1 execute redebrasil-db --command "SELECT name, quality_tier FROM products WHERE quality_tier = 'premium' LIMIT 20;" --remote --json
