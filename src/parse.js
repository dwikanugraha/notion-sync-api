const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7,
  agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

const text = (html) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();

// ponytail: regex HTML parsing, cukup untuk satu tabel portal yang strukturnya tetap; ganti ke HTMLRewriter kalau markup portal berubah drastis.
export function parseJadwalTable(html) {
  const table = html.match(/<table[^>]*class="[^"]*\btable-(?:striped|borderless)\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  if (!table) return [];
  const body = table[1].match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? table[1];

  return [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map((row) => [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]))
    .filter((cols) => cols.length >= 6)
    .map((cols) => ({
      mata_kuliah: text(cols[2].split(/<br\s*\/?>/i)[0]).replace(/\s*-\s*\d+\s*sks.*$/i, '').trim() || 'Tanpa Nama',
      ruangan: text(cols[4]),
      jadwal_string: text(cols[3]),
    }));
}

const pad = (n) => String(n).padStart(2, '0');

// "Senin, 14 Jul 2025 | 14:00 - 16:30" atau "14 Agu 2025 14:00 - 16:30" -> ISO lokal (WIB)
export function parseJadwalString(s) {
  const m = s.match(/(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})\D*?(\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})/);
  const month = m && MONTHS[m[2].slice(0, 3).toLowerCase()];
  if (!month) throw new Error(`Format jadwal tidak dikenali: '${s}'`);

  const date = `${m[3]}-${pad(month)}-${pad(m[1])}`;
  return {
    start: `${date}T${pad(m[4])}:${m[5]}:00`,
    end: `${date}T${pad(m[6])}:${m[7]}:00`,
  };
}
