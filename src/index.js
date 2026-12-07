import { fetchJadwal } from './portal.js';
import { createPage, archiveAllPages } from './notion.js';
import { parseJadwalString } from './parse.js';
import { HttpError } from './http.js';

const json = (data, status = 200) => Response.json(data, { status });

async function pushToNotion(env, items) {
  const sukses = [];
  const gagal = [];
  for (const item of items) {
    const nama = `${item.ruangan} - ${item.mata_kuliah}`;
    try {
      const { start, end } = parseJadwalString(item.jadwal_string);
      const page = await createPage(env, nama, start, end);
      sukses.push({ status: 'sukses', mata_kuliah: nama, notion_page_id: page.id });
    } catch (e) {
      gagal.push({ status: 'gagal', mata_kuliah: nama, error: e.message });
    }
  }
  return {
    message: `Proses sinkronisasi selesai. Sukses: ${sukses.length}, Gagal: ${gagal.length}`,
    sukses,
    gagal,
  };
}

async function cronSync(env) {
  if (!env.DEFAULT_IDENTITY || !env.DEFAULT_PASSWORD) {
    throw new HttpError(500, 'Kredensial default tidak diatur di secrets Worker.');
  }
  // Scrape dulu sebelum menghapus, supaya Notion tidak kosong kalau login/portal gagal.
  const items = await fetchJadwal(env.DEFAULT_IDENTITY, env.DEFAULT_PASSWORD);
  const penghapusan = await archiveAllPages(env);
  const sinkronisasi_baru = items.length
    ? await pushToNotion(env, items)
    : { message: 'Tidak ada jadwal yang ditemukan untuk disinkronkan.' };
  return { penghapusan, sinkronisasi_baru };
}

async function route(request, env) {
  const { pathname, searchParams } = new URL(request.url);

  if (pathname === '/' && request.method === 'GET') {
    return json({ status: 'API Jadwal ke Notion sedang berjalan.' });
  }

  if (pathname === '/api/sync-jadwal' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    if (typeof body?.identity !== 'string' || typeof body?.password !== 'string' || !body.identity || !body.password) {
      throw new HttpError(422, 'Body harus berisi identity dan password (string).');
    }
    const items = await fetchJadwal(body.identity, body.password);
    return json(items.length ? await pushToNotion(env, items) : { message: 'Tidak ada jadwal yang ditemukan untuk disinkronkan.' });
  }

  // Trigger manual cron; menghapus isi database, jadi wajib secret (header atau ?key= untuk browser).
  if (pathname === '/api/cron') {
    const key = searchParams.get('key') ?? request.headers.get('authorization')?.replace(/^Bearer /, '');
    if (!env.CRON_SECRET || key !== env.CRON_SECRET) {
      throw new HttpError(401, 'Unauthorized');
    }
    return json(await cronSync(env));
  }

  throw new HttpError(404, 'Not Found');
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      return json({ detail: e instanceof HttpError ? e.message : 'Terjadi error tidak terduga.' }, e.status ?? 500);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      cronSync(env).then((r) => console.log('Cron selesai:', JSON.stringify(r))),
    );
  },
};
