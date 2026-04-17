const fs = require('fs');

async function test() {
  const rss = await fetch('https://ui.awin.com/productdata-darwin-download/publisher/2831500/8c55eca6b9623ccc2e2ed9a811e1bcb2/1/feedList');
  const txt = await rss.text();
  const lines = txt.split('\n');
  for (const line of lines) {
     if (line.includes('17729') || line.includes('18879') || line.includes('17648')) {
        console.log(line);
     }
  }
}
test();
