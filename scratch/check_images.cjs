
const { execSync } = require('child_process');

try {
    const cmd = `.\\node_modules\\.bin\\wrangler.cmd d1 execute redebrasil-db --command="SELECT name, image_url, platform FROM products ORDER BY created_at DESC LIMIT 30" --remote --json`;
    const output = execSync(cmd).toString();
    console.log(output);
} catch (e) {
    console.error('Query failed:', e.message);
}
