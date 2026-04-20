
async function checkBanners() {
  try {
    const res = await fetch('http://127.0.0.1:8788/api/banners');
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error fetching banners:', err);
  }
}
checkBanners();
