import { HttpError } from './http.js';

const API = 'https://api.notion.com/v1';
// ponytail: Notion rate limit ~3 req/detik, batch 3 paralel cukup untuk jadwal mingguan.
const BATCH = 3;

async function notion(env, path, method, body) {
  if (!env.NOTION_API_KEY || !env.NOTION_DATABASE_ID) {
    throw new HttpError(500, 'Konfigurasi Notion API (Key atau Database ID) tidak ditemukan di server.');
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${env.NOTION_API_KEY}`,
      'content-type': 'application/json',
      'notion-version': '2022-06-28',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, `Error dari Notion API: ${data.message ?? res.statusText}`);
  return data;
}

export const createPage = (env, title, start, end) =>
  notion(env, '/pages', 'POST', {
    parent: { database_id: env.NOTION_DATABASE_ID },
    properties: {
      'Nama Mata Kuliah': { title: [{ text: { content: title } }] },
      Tanggal: { date: { start, end, time_zone: 'Asia/Jakarta' } },
    },
  });

export async function archiveAllPages(env) {
  const ids = [];
  let cursor;
  do {
    const data = await notion(env, `/databases/${env.NOTION_DATABASE_ID}/query`, 'POST', cursor ? { start_cursor: cursor } : {});
    ids.push(...data.results.map((p) => p.id));
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);

  const results = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    results.push(...await Promise.allSettled(
      ids.slice(i, i + BATCH).map((id) => notion(env, `/pages/${id}`, 'PATCH', { archived: true })),
    ));
  }
  const gagal = results.filter((r) => r.status === 'rejected');
  gagal.forEach((r) => console.error('Gagal menghapus page:', r.reason.message));
  return { entri_dihapus: results.length - gagal.length, gagal_dihapus: gagal.length };
}
