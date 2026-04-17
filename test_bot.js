
import fetch from 'node-fetch';

async function test() {
    console.log("Triggering Magalu Bot...");
    const res = await fetch('https://redebrasil.pages.dev/api/magalu-auto-miner', {
        method: 'POST',
        headers: { 
            'x-admin-bypass': 'redebrasil-super-secret-2024',
            'Content-Type': 'application/json'
        }
    });
    console.log("Status:", res.status);
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
}

test();
