
export async function onRequestGet(context) {
    const { env } = context;
    const db = env.DB;

    if (!db) {
        return new Response(JSON.stringify({ error: 'DB missing' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    try {
        // Fetch only active banners
        const { results } = await db.prepare(`
            SELECT * FROM banners 
            WHERE active = 1 
            ORDER BY order_index ASC, created_at DESC
        `).all();

        return new Response(JSON.stringify(results || []), {
            headers: { 
                'Content-Type': 'application/json',
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60'
            }
        });

    } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { 
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
