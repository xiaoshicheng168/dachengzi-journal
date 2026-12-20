// One-off discovery helper: list the data sources and pages the integration can
// access, so the P2.2 build's NOTION_DATA_SOURCE_ID / NOTION_PAGE_ID can be
// derived without printing or storing the token. Reads NOTION_TOKEN from env only.
const token = process.env.NOTION_TOKEN;
if (!token) {
  console.error('DISCOVER_ERROR missing NOTION_TOKEN');
  process.exit(1);
}
const headers = {
  Authorization: 'Bearer ' + token,
  'Notion-Version': '2025-09-03',
  'Content-Type': 'application/json',
};
const rich = (arr) => (arr ?? []).map((t) => t?.plain_text ?? t?.text?.content ?? '').join('');
const titleOf = (obj) => {
  if (Array.isArray(obj?.title)) return rich(obj.title);
  const t = obj?.properties?.title ?? obj?.properties?.标题 ?? obj?.properties?.Name;
  return rich(t?.title);
};
async function call(endpoint, body) {
  const res = await fetch('https://api.notion.com/v1/' + endpoint, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const search = await call('search', { page_size: 100 });
console.log('SEARCH_STATUS', search.status);
for (const r of search.json.results ?? []) {
  console.log('RESULT', r.object, r.id, JSON.stringify(titleOf(r)));
}

for (const r of search.json.results ?? []) {
  if (r.object !== 'data_source') continue;
  const q = await call('data_sources/' + r.id + '/query', { page_size: 100 });
  console.log('QUERY_STATUS', r.id, q.status);
  for (const row of q.json.results ?? []) {
    const p = row.properties ?? {};
    console.log(
      'ROW',
      row.id,
      JSON.stringify(rich(p.标题?.title ?? p.title?.title)),
      JSON.stringify(rich(p.slug?.rich_text)),
      JSON.stringify(rich(p.唯一标识?.rich_text)),
    );
  }
}
