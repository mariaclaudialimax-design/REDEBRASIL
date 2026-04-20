
async function run() {
    console.log('Triggering image rehost for 30 products...');
    try {
        const res = await fetch('http://127.0.0.1:8788/api/rehost-images?limit=30');
        const data = await res.json();
        console.log('Rehost result:', JSON.stringify(data, null, 2));
    } catch (e) {
        console.error('Rehost trigger failed. Is the local server running at 127.0.0.1:8788?', e.message);
    }
}
run();
