const fs = require('fs');

const files = [
  'src/pages/CategoryPage.tsx',
  'src/lib/tracking.ts'
];

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/import \{ supabase \}.*?@\/src\/lib\/supabase['";]*/g, "import { auth } from '@/src/lib/auth';");
  fs.writeFileSync(file, content, 'utf8');
});

console.log('Fixed imports in Category & tracking');
