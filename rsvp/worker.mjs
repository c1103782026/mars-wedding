const invitationOrigin = 'https://c1103782026.github.io';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const recordIdPattern = /^rec[A-Za-z0-9]{4,64}$/;
const requestIdField = '回执编号';
const encoder = new TextEncoder();

function json(status, body, origin) {
  const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff' };
  if (origin === invitationOrigin) headers['Access-Control-Allow-Origin'] = origin;
  return Response.json(body, { status, headers });
}

async function signatureKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function makeReceipt(recordId, key, scope) {
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(scope + recordId));
  return recordId + '.' + hex(new Uint8Array(mac));
}

async function homecomingClientToken(requestId, key) {
  // 飞书要求 UUID v4。即使两场使用相同回执编号，创建请求也有各自稳定的去重令牌。
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode('homecoming-create:' + requestId));
  const bytes = new Uint8Array(mac, 0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = hex(bytes);
  return [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join('-');
}

async function receiptRecord(receipt, key, scope) {
  if (typeof receipt !== 'string' || receipt.length > 135) return null;
  const [id, hex, extra] = receipt.split('.');
  if (extra !== undefined || !recordIdPattern.test(id) || !/^[0-9a-f]{64}$/.test(hex || '')) return null;
  const bytes = Uint8Array.from(hex.match(/../g), part => Number.parseInt(part, 16));
  const ok = await crypto.subtle.verify('HMAC', key, bytes, encoder.encode(scope + id));
  return ok ? id : null;
}

async function readGuest(request) {
  // Limit the body even when a streaming client omits Content-Length.
  if (!request.body) return null;
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let length = 0, text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 2048) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(text + decoder.decode()); } catch { return null; }
}

async function findSubmission(records, requestId, options) {
  const url = new URL(records);
  url.search = new URLSearchParams({
    filter: 'CurrentValue.[' + requestIdField + '] = "' + requestId + '"',
    field_names: JSON.stringify([requestIdField]), page_size: '2'
  });
  const result = await fetch(url, { ...options, method: 'GET', cache: 'no-store' });
  if (!result.ok) throw new Error('Lookup failed');
  const reply = await result.json();
  if (reply.code !== 0 || reply.data?.has_more !== false) throw new Error('Unconfirmed lookup');
  const { items, total } = reply.data;
  // Feishu omits items when a filtered list is empty.
  if (items == null && total === 0) return null;
  if (!Array.isArray(items) || items.length > 1 || (total !== undefined && total !== items.length)) {
    throw new Error('Unconfirmed lookup');
  }
  if (!items.length) return null;
  const value = items[0].fields?.[requestIdField];
  const text = Array.isArray(value) ? value.map(part => part.text).join('') : value;
  if (text !== requestId || !recordIdPattern.test(items[0].record_id || '')) throw new Error('Invalid match');
  return items[0].record_id;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const path = new URL(request.url).pathname;
    const homecoming = path === '/api/homecoming-rsvp';
    if (!homecoming && path !== '/api/guest-rsvp') return json(404, { ok: false }, origin);
    if (origin !== invitationOrigin) return json(403, { ok: false }, origin);
    if (request.method === 'OPTIONS') return new Response(null, {
      status: 204, headers: {
        'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', 'Vary': 'Origin'
      }
    });
    if (request.method !== 'POST') return json(405, { ok: false }, origin);
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json(415, { ok: false }, origin);
    }
    const data = await readGuest(request);
    const name = typeof data?.name === 'string' ? data.name.trim() : '';
    if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name) ||
        !Number.isSafeInteger(data.count) || data.count < 1 ||
        typeof data.requestId !== 'string' || !uuid.test(data.requestId)) {
      return json(400, { ok: false }, origin);
    }
    const tableId = homecoming ? env.FEISHU_HOMECOMING_TABLE_ID : env.FEISHU_TABLE_ID;
    if (!tableId || !env.FEISHU_BASE_TOKEN || !env.FEISHU_TABLE_ID || !env.FEISHU_PERSONAL_TOKEN ||
        !env.RECEIPT_SECRET || (homecoming && tableId === env.FEISHU_TABLE_ID)) {
      return json(503, { ok: false }, origin);
    }

    try {
      const key = await signatureKey(env.RECEIPT_SECRET);
      const scope = homecoming ? 'homecoming-rsvp:' : 'wedding-rsvp:';
      const base = encodeURIComponent(env.FEISHU_BASE_TOKEN), table = encodeURIComponent(tableId);
      const endpoint = new URL('https://base-api.feishu.cn/open-apis/bitable/v1/apps/' + base + '/tables/' + table + '/records');
      const options = {
        headers: { Authorization: 'Bearer ' + env.FEISHU_PERSONAL_TOKEN, 'Content-Type': 'application/json' },
        redirect: 'manual', signal: AbortSignal.timeout(10000)
      };
      const fields = { '姓名': name, '出席人数（含本人）': data.count };
      let recordId;
      if (data.receipt !== undefined) {
        recordId = await receiptRecord(data.receipt, key, scope);
        if (!recordId) return json(403, { ok: false }, origin);
        endpoint.pathname += '/' + recordId;
      } else {
        const existing = await findSubmission(endpoint, data.requestId, options);
        if (existing) return json(200, { ok: true, receipt: await makeReceipt(existing, key, scope) }, origin);
        fields[requestIdField] = data.requestId;
        endpoint.searchParams.set('client_token', homecoming ? await homecomingClientToken(data.requestId, key) : data.requestId);
      }
      const result = await fetch(endpoint, {
        ...options, method: recordId ? 'PUT' : 'POST', body: JSON.stringify({ fields })
      });
      const reply = await result.json();
      // Two creates may both read an empty result. Feishu rejects the second without returning the row ID.
      if (!recordId && reply.code === 1254608) {
        const existing = await findSubmission(endpoint, data.requestId, options);
        if (existing) return json(200, { ok: true, receipt: await makeReceipt(existing, key, scope) }, origin);
      }
      const savedId = reply.data?.record?.record_id;
      if (!result.ok || reply.code !== 0 || !recordIdPattern.test(savedId || '') || (recordId && savedId !== recordId)) {
        return json(502, { ok: false }, origin);
      }
      return json(200, { ok: true, receipt: await makeReceipt(savedId, key, scope) }, origin);
    } catch {
      return json(502, { ok: false }, origin);
    }
  }
};
