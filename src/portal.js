import { parseJadwalTable } from './parse.js';
import { HttpError } from './http.js';

const BASE = 'https://portal.pknstan.ac.id';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const cookieHeader = (jar) => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');

const mergeCookies = (jar, setCookies) =>
  new Map([...jar, ...setCookies.map((c) => c.split(';')[0].split(/=(.*)/s).slice(0, 2))]);

// fetch yang ikut redirect manual sambil membawa cookie (pengganti requests.Session)
async function request(url, init, jar) {
  for (let hop = 0; hop < 10; hop++) {
    const res = await fetch(url, {
      ...init,
      redirect: 'manual',
      headers: { ...init.headers, 'user-agent': UA, cookie: cookieHeader(jar) },
    });
    jar = mergeCookies(jar, res.headers.getSetCookie());
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return { res, url, jar };
    url = new URL(location, url).href;
    init = { method: 'GET' };
  }
  throw new HttpError(503, 'Terlalu banyak redirect dari portal.');
}

export async function fetchJadwal(identity, password) {
  try {
    const loginUrl = `${BASE}/auth/masuk`;
    let { jar } = await request(loginUrl, { method: 'GET' }, new Map());
    ({ jar } = await request(loginUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ identity, password }),
    }, jar));

    const { res, url } = await request(`${BASE}/stud/jadkul/kulnow`, { method: 'GET' }, jar);
    if (url.includes('auth/masuk')) throw new HttpError(401, 'Login Gagal. Periksa kembali NPM dan Password Anda.');
    if (!res.ok) throw new HttpError(502, `Portal membalas status ${res.status}`);
    return parseJadwalTable(await res.text());
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(503, `Error koneksi ke portal: ${e.message}`);
  }
}
