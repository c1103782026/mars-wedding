import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './worker.mjs';

test('重试、同时提交和修改人数都只确认同一份飞书回执', async (t) => {
  const env = {
    FEISHU_BASE_TOKEN: 'test-base', FEISHU_TABLE_ID: 'test-table',
    FEISHU_PERSONAL_TOKEN: 'test-token', RECEIPT_SECRET: 'test-secret'
  };
  const rows = new Map(), clientTokens = new Set();
  let duplicateReplies = 0, failLookup = false;
  let initialReads = 0, release;
  const simultaneousReads = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
    const endpoint = new URL(url);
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

  async function submit(data) {
    return worker.fetch(new Request('https://example.test/api/guest-rsvp', {
      method: 'POST', headers: { Origin: 'https://c1103782026.github.io', 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }), env);
  }
  async function receipt(data) {
    const response = await submit(data);
    assert.equal(response.status, 200);
    return (await response.json()).receipt;
  }
  const guests = Array.from({ length: 100 }, (_, i) => ({
    name: '同名宾客', count: i % 4 + 1, requestId: crypto.randomUUID()
  }));
  const results = await Promise.all([...guests, ...guests.slice(0, 40)].map(receipt));
  assert.equal(rows.size, 100);
  assert.equal(new Set(results).size, 100);
  assert.deepEqual(results.slice(100), results.slice(0, 40));
  assert.ok(duplicateReplies > 0);
  clientTokens.clear(); // 飞书的短期去重缓存到期后，延迟重试仍应找回原记录。
  assert.equal(await receipt(guests[0]), results[0]);
  const edits = await Promise.all(guests.slice(0, 10).map((g, i) => receipt({
    ...g, requestId: crypto.randomUUID(), receipt: results[i], count: g.count + 1
  })));
  assert.deepEqual(edits, results.slice(0, 10));
  assert.equal(rows.size, 100);
  assert.equal([...rows.values()].reduce((n, r) => n + r.fields['出席人数（含本人）'], 0), 260);
  assert.equal(await receipt(guests[0]), results[0]);
  failLookup = true;
  assert.equal((await submit({ ...guests[0], requestId: crypto.randomUUID() })).status, 502);
  assert.equal(rows.size, 100);
});
