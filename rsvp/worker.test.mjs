import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import worker from './worker.mjs';

test('两场宴席独立写表，同场重试、并发和修改只确认一份回执', async (t) => {
  const env = {
    FEISHU_BASE_TOKEN: 'test-base', FEISHU_TABLE_ID: 'test-table', FEISHU_HOMECOMING_TABLE_ID: 'return-table',
    FEISHU_PERSONAL_TOKEN: 'test-token', RECEIPT_SECRET: 'test-secret'
  };
  const weddingRows = new Map(), homecomingRows = new Map(), clientTokens = new Set();
  const tables = new Map([[env.FEISHU_TABLE_ID, weddingRows], [env.FEISHU_HOMECOMING_TABLE_ID, homecomingRows]]);
  let duplicateReplies = 0, failLookup = false;
  let initialReads = 0, release;
  const simultaneousReads = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
    const endpoint = new URL(url);
    const rows = tables.get(endpoint.pathname.split('/tables/')[1]?.split('/')[0]);
    assert.ok(rows);
    if (!options.method || options.method === 'GET') {
      if (failLookup) return Response.json({ code: 999 }, { status: 503 });
      const id = /^CurrentValue\.\[回执编号\] = "([a-f0-9-]+)"$/.exec(endpoint.searchParams.get('filter'))?.[1];
      assert.ok(id);
      const items = [...rows.values()].filter(row => row.fields['回执编号'] === id);
      if (id === guests[0].requestId && initialReads < 2) {
        if (++initialReads === 2) release();
        await simultaneousReads;
      }
      const data = { has_more: false, total: items.length };
      if (items.length) data.items = items;
      return Response.json({ code: 0, data });
    }
    const { fields } = JSON.parse(options.body);
    if (options.method === 'POST') {
      const token = endpoint.searchParams.get('client_token');
      if (clientTokens.has(token)) {
        duplicateReplies++;
        return Response.json({ code: 1254608, msg: 'Same API requests are submitted repeatedly.' }, { status: 403 });
      }
      clientTokens.add(token);
      const record_id = 'recMock' + (rows.size + 1);
      const record = { record_id, fields };
      rows.set(record_id, record);
      return Response.json({ code: 0, data: { record } });
    }
    assert.equal(options.method, 'PUT');
    const record = rows.get(endpoint.pathname.split('/').pop());
    assert.ok(record);
    Object.assign(record.fields, fields);
    return Response.json({ code: 0, data: { record } });
  });

  async function submit(data, path = '/api/guest-rsvp', bindings = env) {
    return worker.fetch(new Request('https://example.test' + path, {
      method: 'POST', headers: { Origin: 'https://c1103782026.github.io', 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }), bindings);
  }
  async function receipt(data, path) {
    const response = await submit(data, path);
    assert.equal(response.status, 200);
    return (await response.json()).receipt;
  }
  const guests = Array.from({ length: 100 }, (_, i) => ({
    name: '同名宾客', count: i % 4 + 1, requestId: crypto.randomUUID()
  }));
  const results = await Promise.all([...guests, ...guests.slice(0, 40)].map(g => receipt(g)));
  assert.equal(weddingRows.size, 100);
  assert.equal(new Set(results).size, 100);
  assert.deepEqual(results.slice(100), results.slice(0, 40));
  assert.ok(duplicateReplies > 0);
  clientTokens.clear(); // 飞书的短期去重缓存到期后，延迟重试仍应找回原记录。
  assert.equal(await receipt(guests[0]), results[0]);
  const edits = await Promise.all(guests.slice(0, 10).map((g, i) => receipt({
    ...g, requestId: crypto.randomUUID(), receipt: results[i], count: g.count + 1
  })));
  assert.deepEqual(edits, results.slice(0, 10));
  assert.equal(weddingRows.size, 100);
  assert.equal([...weddingRows.values()].reduce((n, r) => n + r.fields['出席人数（含本人）'], 0), 260);
  assert.equal(await receipt(guests[0]), results[0]);
  failLookup = true;
  assert.equal((await submit({ ...guests[0], requestId: crypto.randomUUID() })).status, 502);
  assert.equal(weddingRows.size, 100);
  failLookup = false;

  const path = '/api/homecoming-rsvp', guest = guests[0];
  const originalId = results[0].split('.')[0];
  const legacyReceipt = originalId + '.' + createHmac('sha256', env.RECEIPT_SECRET)
    .update('wedding-rsvp:' + originalId).digest('hex');
  assert.equal(results[0], legacyReceipt);
  clientTokens.add(guest.requestId); // 飞书即使跨表缓存创建令牌，也不能吞掉另一场登记。
  const homeReceipts = await Promise.all([receipt(guest, path), receipt(guest, path)]);
  const homeReceipt = homeReceipts[0];
  assert.equal(homeReceipts[1], homeReceipt);
  assert.notEqual(homeReceipt, legacyReceipt);
  assert.equal(homecomingRows.size, 1);
  assert.equal(await receipt({ ...guest, receipt: homeReceipt, count: 5 }, path), homeReceipt);
  assert.equal(homecomingRows.values().next().value.fields['出席人数（含本人）'], 5);
  assert.equal(weddingRows.get(originalId).fields['出席人数（含本人）'], guest.count + 1);
  assert.equal((await submit({ ...guest, receipt: legacyReceipt }, path)).status, 403);
  assert.equal((await submit({ ...guest, receipt: homeReceipt })).status, 403);
  for (const invalid of [undefined, env.FEISHU_TABLE_ID]) {
    assert.equal((await submit(guest, path, { ...env, FEISHU_HOMECOMING_TABLE_ID: invalid })).status, 503);
  }
  assert.equal((await submit(guest, '/api/unknown')).status, 404);
  assert.equal(await receipt(guest, path), homeReceipt);
  assert.equal(await receipt(guest), legacyReceipt);
});
