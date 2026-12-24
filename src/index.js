// Files in public/ are served first; every other request lands here.
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/health') {
      const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM items').first();
      return Response.json({ items: row.n });
    }
    return new Response('Not found', { status: 404 });
  },
};
