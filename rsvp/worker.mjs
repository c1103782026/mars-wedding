const invitationOrigin = 'https://c1103782026.github.io';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const recordIdPattern = /^rec[A-Za-z0-9]{4,64}$/;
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

async function makeReceipt(recordId, key) {
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode('wedding-rsvp:' + recordId));
  const hex = Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('');
  return recordId + '.' + hex;
}

async function receiptRecord(receipt, key) {
  if (typeof receipt !== 'string' || receipt.length > 135) return null;
  const [id, hex, extra] = receipt.split('.');
  if (extra !== undefined || !recordIdPattern.test(id) || !/^[0-9a-f]{64}$/.test(hex || '')) return null;
  const bytes = Uint8Array.from(hex.match(/../g), part => Number.parseInt(part, 16));
  const ok = await crypto.subtle.verify('HMAC', key, bytes, encoder.encode('wedding-rsvp:' + id));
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

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (new URL(request.url).pathname !== '/api/guest-rsvp') return json(404, { ok: false }, origin);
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
        !Number.isSafeInteger(data.count) || data.count < 1 || !uuid.test(data.requestId)) {
      return json(400, { ok: false }, origin);
    }
    if (!env.FEISHU_BASE_TOKEN || !env.FEISHU_TABLE_ID || !env.FEISHU_PERSONAL_TOKEN || !env.RECEIPT_SECRET) {
      return json(503, { ok: false }, origin);
    }

    try {
      const key = await signatureKey(env.RECEIPT_SECRET);
      const base = encodeURIComponent(env.FEISHU_BASE_TOKEN), table = encodeURIComponent(env.FEISHU_TABLE_ID);
      const endpoint = new URL('https://base-api.feishu.cn/open-apis/bitable/v1/apps/' + base + '/tables/' + table + '/records');
      let recordId;
      if (data.receipt !== undefined) {
        recordId = await receiptRecord(data.receipt, key);
        if (!recordId) return json(403, { ok: false }, origin);
        endpoint.pathname += '/' + recordId;
      } else {
        // Feishu uses client_token to deduplicate a retried create request.
        endpoint.searchParams.set('client_token', data.requestId);
      }
      const result = await fetch(endpoint, {
        method: recordId ? 'PUT' : 'POST',
        headers: { Authorization: 'Bearer ' + env.FEISHU_PERSONAL_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { '姓名': name, '出席人数（含本人）': data.count } }),
        redirect: 'manual', signal: AbortSignal.timeout(10000)
      });
      if (!result.ok) return json(502, { ok: false }, origin);
      const reply = await result.json();
      const savedId = reply.data?.record?.record_id;
      if (reply.code !== 0 || !recordIdPattern.test(savedId || '') || (recordId && savedId !== recordId)) {
        return json(502, { ok: false }, origin);
      }
      return json(200, { ok: true, receipt: await makeReceipt(savedId, key) }, origin);
    } catch {
      return json(502, { ok: false }, origin);
    }
  }
};
