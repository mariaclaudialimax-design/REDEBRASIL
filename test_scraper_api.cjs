const SCRAPER_API_KEY = '471bc68c6334d460fe459dc97a72a12b';
const targetUrl = 'https://www.magazinevoce.com.br/magazineredebrasiloferta/celulares-e-smartphones/l/te/';
const url = `http://api.scraperapi.com?api_key=${SCRAPER_API_KEY}&url=${encodeURIComponent(targetUrl)}&country_code=br`;

async function test() {
  console.log(`Fetching from ScraperAPI without premium...`);
  const response = await fetch(url);
  const text = await response.text();
  console.log('Status:', response.status);
  console.log('Length:', text.length);
  const match = text.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs);
  console.log('JSON-LD Matches:', match ? match.length : 0);
  if (match) {
     console.log('Sample match length:', match[0].length);
  } else {
     console.log('Snippet:', text.slice(0, 300));
  }
}

test();
