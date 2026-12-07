import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJadwalTable, parseJadwalString } from '../src/parse.js';

test('parseJadwalString: format portal dengan pipe', () => {
  assert.deepEqual(parseJadwalString('Senin, 14 Jul 2025 | 14:00 - 16:30'), {
    start: '2025-07-14T14:00:00', end: '2025-07-14T16:30:00',
  });
});

test('parseJadwalString: bulan Indonesia, tanpa pipe', () => {
  assert.deepEqual(parseJadwalString('5 Agu 2025 7:30 - 9.10'), {
    start: '2025-08-05T07:30:00', end: '2025-08-05T09:10:00',
  });
});

test('parseJadwalString: format rusak dilempar', () => {
  assert.throws(() => parseJadwalString('TBA'), /tidak dikenali/);
});

test('parseJadwalTable: ambil nama, ruangan, jadwal', () => {
  const html = `<table class="table table-striped"><thead><tr><th>No</th></tr></thead><tbody>
    <tr><td>1</td><td>X</td><td>Akuntansi &amp; Pajak - 3 SKS<br/>Dosen A</td>
    <td>Senin, 14 Jul 2025 | 14:00 - 16:30</td><td> G.201 </td><td>-</td></tr>
    <tr><td>kurang kolom</td></tr></tbody></table>`;
  assert.deepEqual(parseJadwalTable(html), [
    { mata_kuliah: 'Akuntansi & Pajak', ruangan: 'G.201', jadwal_string: 'Senin, 14 Jul 2025 | 14:00 - 16:30' },
  ]);
});

test('parseJadwalTable: tanpa tabel -> kosong', () => {
  assert.deepEqual(parseJadwalTable('<p>login</p>'), []);
});
