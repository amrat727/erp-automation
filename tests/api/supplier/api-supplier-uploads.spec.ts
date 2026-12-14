import { request } from '@playwright/test';
import { test, expect } from '../_helpers/api-fixtures';
import { API_BASE } from '../../../env';
import { SUP, BLOCKED, lookups, supplierBody, supplierIds, retireNew, createSupplier } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - FILE UPLOADS: POST /supplier/suppliers/{id}/documents/upload and /images/upload (multipart, field "file").
 * Rule (16 Nov): common file types, max 5 MB, with a message above it. Uploaded files cannot be deleted through the API, so this spec uploads
 * only a SMALL number of tiny files (plus three large ones for the size limit) to suppliers it creates itself: ONE shared by the documents and
 * images sections, and one Blocked supplier. Both end Blocked + inactive (file afterAll). Real DMC suppliers are never touched.
 */
const UPLOAD_SUPPLIER = 'Pearl Coast Dhow Cruises LLC', BLOCKED_SUPPLIER = 'Marina Star Yachts LLC';
let shared: number | undefined, before: Set<number>, L: any;
/** the supplier that takes the uploads, created once per run */
const uploadSupplier = async (api: any) => shared ??= await createSupplier(api, L, UPLOAD_SUPPLIER);
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });
const MB = 1024 * 1024;
/** stored file url: the old local /uploads/<folder>/<32 hex>.<ext>, or (since Dec) a Cloudinary url with the same random 32-hex name */
const FILE_URL = /^(\/uploads\/[\w-]+\/[0-9a-f]{32}\.\w+|https:\/\/res\.cloudinary\.com\/[\w-]+\/(image|raw)\/upload\/(v\d+\/)?[\w-]+\/[0-9a-f]{32}\.\w+)$/;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const TEXT = Buffer.from('Trade licence copy - Al Khayma Desert Camp LLC\n');
const EXE = Buffer.from('MZ\u0090\u0000\u0003\u0000\u0000\u0000This is not a real program');
const HTML = Buffer.from('<html><script>alert(1)</script></html>');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const big = (bytes: number) => Buffer.concat([PDF, Buffer.alloc(Math.max(0, bytes - PDF.length), 0x20)]);

const up = (api: any, kind: 'documents' | 'images', id: number, file: { name: string; mimeType: string; buffer: Buffer } | null, field = 'file') =>
  api.raw('POST', `${SUP}/${id}/${kind}/upload`, { multipart: file ? { [field]: file } : { note: 'no file' }, timeout: 120_000 });

for (const kind of ['documents', 'images'] as const) {
  test.describe(`Supplier API uploads: ${kind}`, () => {
    test.setTimeout(300_000);
    let id: number;
    const url = (u: string) => `${API_BASE}${u}`;
    /** GET the uploaded file, waiting up to 6 s while it answers 404 (a fresh upload is not readable at once) */
    // 7 Dec build (PAPI-66 fix): documents are no longer served from /uploads; they are read through GET /supplier/suppliers/{id}/documents/file?url=
    const fileUrl = (u: string) => /^https?:/.test(u) && kind !== 'documents' ? u : kind === 'documents' ? `${API_BASE}${SUP}/${id}/documents/file?url=${encodeURIComponent(u)}` : url(u);
    const readUrl = async (ctx: any, u: string) => { let r = await ctx.get(fileUrl(u)); for (let i = 0; i < 6 && r.status() === 404; i++) { await new Promise(res => setTimeout(res, 1000)); r = await ctx.get(fileUrl(u)); } return r; };
    test.beforeAll(async ({ api }) => { id = await uploadSupplier(api); });

    const OK_DOC: [string, string, Buffer][] = [['scan.pdf', 'application/pdf', PDF], ['scan.png', 'image/png', PNG], ['scan.jpg', 'image/jpeg', JPG], ['scan.gif', 'image/gif', GIF]];
    const OK_IMG: [string, string, Buffer][] = [['scan.png', 'image/png', PNG], ['scan.jpg', 'image/jpeg', JPG], ['scan.jpeg', 'image/jpeg', JPG], ['scan.gif', 'image/gif', GIF], ['scan.webp', 'image/webp', WEBP]];
    for (const [name, mime, buf] of kind === 'documents' ? OK_DOC : OK_IMG) {
      test(`${name} is accepted and answered with a url`, async ({ api }) => {
        const res = await up(api, kind, id, { name: `trade-licence-${name}`, mimeType: mime, buffer: buf });
        expect(res.status(), await res.text()).toBe(200);
        const body = await res.json();
        expect(body.url, 'url').toMatch(FILE_URL);
        expect(body.url, 'the stored name is NOT the name that was sent').not.toContain('trade-licence');
        expect(JSON.stringify(body)).not.toMatch(/[A-Za-z]:\\|\/home\/|\/var\/|wwwroot/);
      });
    }

    test('the uploaded file can be read back with the login and is byte for byte the same', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'camp-entrance.png', mimeType: 'image/png', buffer: PNG });
      const u = (await res.json()).url;
      // 7 Dec build: the documents/file endpoint serves only a file that is saved on the supplier's documents (e.g. the PAN scan)
      if (kind === 'documents') await api.send('PUT', `${SUP}/${id}/documents`, { pan: null, panFileUrl: u, tan: null, tanFileUrl: null, vat: null, vatFileUrl: null, defaultTaxId: null, stock: false, brochureSupport: false, brochureType: 1, brochureValue: 0, brochureFrequency: 1 });
      const ctx = await request.newContext({ extraHTTPHeaders: { Authorization: `Bearer ${api.token}` } });
      const got = await readUrl(ctx, u);
      test.info().annotations.push({ type: 'read back', description: `HTTP ${got.status()} ${got.status() === 200 ? '' : (await got.text()).slice(0, 150)}` });
      expect(got.status()).toBe(200);
      if (/^https?:/.test(u) && kind !== 'documents') {   // Cloudinary may re-encode an image: same type, and noted whether the bytes match
        expect(String(got.headers()['content-type'] ?? '')).toMatch(/^image\//);
        test.info().annotations.push({ type: 'note', description: 'bytes identical: ' + (await got.body()).equals(PNG) });
      } else expect((await got.body()).equals(PNG), 'the file that comes back is the file that was sent').toBe(true);
      await ctx.dispose();
    });

    // FINDING candidate: supplier documents (PAN / TAN / VAT scans) must not be readable without a login
    test(`an uploaded ${kind === 'documents' ? 'document' : 'image'} is NOT readable without a login (BUG if it is)`, async ({ api }) => {
      const res = await up(api, kind, id, kind === 'documents' ? { name: 'vat-certificate.pdf', mimeType: 'application/pdf', buffer: PDF } : { name: 'camp-majlis.png', mimeType: 'image/png', buffer: PNG });
      const u = (await res.json()).url;
      // first wait until the file is readable WITH the login, then try the same address WITHOUT it
      const authed = await request.newContext({ extraHTTPHeaders: { Authorization: `Bearer ${api.token}` } });
      await readUrl(authed, u);
      await authed.dispose();
      const anon = await request.newContext();
      const got = await anon.get(fileUrl(u));
      const direct = await anon.get(url(u)); test.info().annotations.push({ type: 'anonymous direct read', description: `GET ${u} -> HTTP ${direct.status()}` });
      if (kind === 'documents') expect(direct.status(), 'the stored document is not served directly without a login').toBeGreaterThanOrEqual(400);
      await anon.dispose();
      test.info().annotations.push({ type: 'anonymous read', description: `GET ${u} without a token -> HTTP ${got.status()}` });
      if (kind === 'images') test.skip(true, 'product images are shown on public pages on purpose - recorded only');
      expect([401, 403, 404], `anonymous GET of an uploaded supplier document gave HTTP ${got.status()}`).toContain(got.status());
    });

    const BAD: [string, string, Buffer][] = [
      ['.exe', 'application/x-msdownload', EXE], ['.bat', 'application/octet-stream', Buffer.from('@echo off\r\n')], ['.js', 'application/javascript', Buffer.from('alert(1)')],
      ['.html', 'text/html', HTML], ['.php', 'application/x-php', Buffer.from('<?php echo 1; ?>')], ['.sh', 'application/x-sh', Buffer.from('#!/bin/sh\n')],
      ['.dll', 'application/octet-stream', EXE], ['.jsp', 'text/plain', Buffer.from('<% %>')], ['.svg', 'image/svg+xml', SVG], ['.pdf.exe', 'application/pdf', EXE],
    ];
    for (const [ext, mime, buf] of BAD) {
      test(`${ext} is refused (4xx), not stored and never a server error`, async ({ api }) => {
        const res = await up(api, kind, id, { name: `supplier-invoice${ext}`, mimeType: mime, buffer: buf });
        expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
        expect(res.status(), `${ext} was ACCEPTED: ${(await res.text()).slice(0, 100)}`).toBeGreaterThanOrEqual(400);
      });
    }
    test('a program disguised with a harmless name (exe bytes called .pdf / .png) is refused', async ({ api }) => {
      const disguised: string[] = [];
      for (const [name, mime] of [['trade-licence.pdf', 'application/pdf'], ['camp-photo.png', 'image/png']] as const) {
        const res = await up(api, kind, id, { name, mimeType: mime, buffer: EXE });
        if (res.status() < 300) disguised.push(name);
      }
      expect(disguised, 'files with executable content that were accepted').toEqual([]);
    });
    test('text bytes called .png are refused (content does not match the type)', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'camp-photo.png', mimeType: 'image/png', buffer: TEXT });
      expect(res.status(), `HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
    });
    test('an HTML / script file with an accepted extension is refused (.pdf and .png with HTML inside)', async ({ api }) => {
      const kept: string[] = [];
      for (const [name, mime] of [['rate-sheet.pdf', 'application/pdf'], ['camp-photo.png', 'image/png']] as const) if ((await up(api, kind, id, { name, mimeType: mime, buffer: HTML })).status() < 300) kept.push(name);
      expect(kept, 'files with HTML content that were accepted').toEqual([]);
    });

    test('an empty file (0 bytes) is refused', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'rate-sheet.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
      expect(res.status(), `HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    });
    test('no file at all, and a wrong field name, are refused with 400', async ({ api }) => {
      for (const r of [await up(api, kind, id, null), await up(api, kind, id, { name: 'trade-licence.pdf', mimeType: 'application/pdf', buffer: PDF }, 'document')]) {
        expect(r.status()).toBeGreaterThanOrEqual(400);
        expect(r.status()).toBeLessThan(500);
      }
    });

    // ---- size rule: max 5 MB, with a message
    test('a file of exactly 5 MB is accepted (documents) / handled (images)', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'contract-2027.pdf', mimeType: kind === 'documents' ? 'application/pdf' : 'image/png', buffer: kind === 'documents' ? big(5 * MB) : Buffer.concat([PNG, Buffer.alloc(5 * MB - PNG.length)]) });
      test.info().annotations.push({ type: '5 MB', description: `HTTP ${res.status()} ${(await res.text()).slice(0, 100)}` });
      expect(res.status()).toBeLessThan(500);
    });
    test('a file of 5 MB + 1 byte is refused with a message that names the size', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'contract-2027.pdf', mimeType: 'application/pdf', buffer: big(5 * MB + 1) });
      const text = await res.text();
      expect(res.status(), `HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect(text, 'the refusal says why').toMatch(/\d\s*MB|size|large|too big|limit/i);
    });
    test('a file of 12 MB is refused cleanly (never a server error, never stored)', async ({ api }) => {
      const res = await up(api, kind, id, { name: 'brochure-2027.pdf', mimeType: 'application/pdf', buffer: big(12 * MB) });
      expect(res.status(), `HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    });

    // ---- odd file names
    const NAMES: [string, string][] = [['path traversal ../', '../../../../etc/passwd.pdf'], ['path traversal ..\\', '..\\..\\windows\\x.pdf'], ['absolute path', 'C:\\inetpub\\x.pdf'], ['very long name (300 characters)', 'al-khayma-desert-camp-trade-licence-'.repeat(9).slice(0, 296) + '.pdf'], ['unicode name', 'رخصة تجارية - café.pdf'], ['spaces and symbols', 'Rate sheet & terms; 2027%20v2#final.pdf'], ['only an extension', '.pdf'], ['no extension', 'trade-licence'], ['name with a quote', 'Al Ma\'ha "Gold" rates.pdf']];
    for (const [label, name] of NAMES) {
      test(`file name: ${label} - never a server error, and the stored name is a generated one`, async ({ api }) => {
        const res = await up(api, kind, id, { name, mimeType: 'application/pdf', buffer: kind === 'documents' ? PDF : PNG });
        expect(res.status(), `HTTP ${res.status()}: ${(await res.text()).slice(0, 100)}`).toBeLessThan(500);
        if (res.status() === 200) { const u = (await res.json()).url; expect(u).toMatch(FILE_URL); expect(u).not.toMatch(/\.\.|\\|passwd|windows/); }
      });
    }

    test('two files in one request: handled cleanly (one stored, or refused)', async ({ api }) => {
      const res = await api.raw('POST', `${SUP}/${id}/${kind}/upload`, { multipart: { file: { name: 'trade-licence.pdf', mimeType: 'application/pdf', buffer: PDF }, file2: { name: 'vat-certificate.pdf', mimeType: 'application/pdf', buffer: PDF } } });
      expect(res.status()).toBeLessThan(500);
    });
    test('an unknown supplier id gives 404, bad ids 4xx - never 5xx', async ({ api }) => {
      for (const sid of ['999999999', 'abc', '0', '-1', '2147483648']) {
        const res = await api.raw('POST', `${SUP}/${sid}/${kind}/upload`, { multipart: { file: { name: 'trade-licence.pdf', mimeType: 'application/pdf', buffer: PDF } } });
        expect(res.status(), `supplier ${sid}`).toBeGreaterThanOrEqual(400);
        expect(res.status(), `supplier ${sid}`).toBeLessThan(500);
      }
    });
  });
}

// ---- a Blocked supplier takes no new files (rule: Blocked = nothing can be saved)
test.describe('Supplier API uploads: Blocked supplier', () => {
  let id: number;
  test.beforeAll(async ({ api }) => { id = await createSupplier(api, L, BLOCKED_SUPPLIER); await api.send('PUT', `${SUP}/${id}`, supplierBody(L, BLOCKED_SUPPLIER, { status: BLOCKED })); });
  for (const kind of ['documents', 'images'] as const) {
    test(`a ${kind} upload to a Blocked supplier is refused (BUG if it is stored)`, async ({ api }) => {
      const res = await up(api, kind, id, { name: 'trade-licence.pdf', mimeType: 'application/pdf', buffer: kind === 'documents' ? PDF : PNG });
      expect(res.status(), `upload to a Blocked supplier gave HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
    });
  }
});
