import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';

// Wikimedia Enterprise On-demand article lookup.
// Keeps WIKIMEDIA_TOKEN server-side; requires a signed-in user.
// Body: { name: "Gospel of John", project?: "enwiki" }

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => null);
    const name = String(body?.name || '').trim();
    const project = String(body?.project || 'enwiki').trim();
    if (!name) return Response.json({ error: 'name required' }, { status: 400 });

    const token = Deno.env.get('WIKIMEDIA_TOKEN');
    if (!token) return Response.json({ error: 'WIKIMEDIA_TOKEN not configured' }, { status: 500 });

    const res = await fetch(
      `https://api.enterprise.wikimedia.com/v2/articles/${encodeURIComponent(name.replace(/ /g, '_'))}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          filters: [{ field: 'is_part_of.identifier', value: project }],
          fields: ['name', 'identifier', 'abstract', 'url', 'date_modified', 'article_body'],
          limit: 1,
        }),
      }
    );

    if (res.status === 401) return Response.json({ error: 'Wikimedia token expired or invalid' }, { status: 401 });
    if (res.status === 404) return Response.json({ error: 'Not found (names are case-sensitive; redirects 404)' }, { status: 404 });
    if (!res.ok) return Response.json({ error: await res.text() }, { status: res.status });

    const data = await res.json();
    return Response.json(Array.isArray(data) ? (data[0] ?? null) : data);
  } catch (e) {
    return Response.json({ error: e?.message || 'Unexpected error' }, { status: 500 });
  }
});
