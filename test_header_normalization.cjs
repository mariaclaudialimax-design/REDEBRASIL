// Testar normalizeHeader
function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const header = ['Advertiser ID', 'Advertiser Name', 'Primary Region', 'Membership Status', 'Datafeed Format', 'Feed ID', 'Feed Name', 'Language', 'Vertical', 'Last Imported', 'Last Checked', 'No of products', 'URL'];

console.log('Original headers:');
console.log(header);

console.log('\nNormalized headers:');
const normalized = header.map(normalizeHeader);
console.log(normalized);

function findHeaderIndex(headers, candidates) {
  for (const candidate of candidates) {
    const index = headers.indexOf(candidate);
    if (index >= 0) return index;
  }
  return -1;
}

console.log('\nSearching for:');
console.log('  advertiser_id:', findHeaderIndex(normalized, ['advertiser_id', 'merchant_id']));
console.log('  merchant_id:', findHeaderIndex(normalized, ['merchant_id']));
console.log('  No of products:', findHeaderIndex(normalized, ['no_of_products', 'num_products']));
