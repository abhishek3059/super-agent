// Self-checks for voice send_task in core mode (R-02.5): the offer, the body posted to the core, and that
// the core token and job text stay out of logs and replies. The core API is a mocked fetch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

process.env.HQ_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-core-test-'));
process.env.PORT = '8787';
process.env.MAX_BOTS = '16';
const { env, coreSettings } = await import('../src/env.js');
const { createSession } = await import('../src/lib/auth.js');
const { db } = await import('../src/db.js');
const { api } = await import('../src/routes.js');
const { initRooms } = await import('../src/agent/rooms.js');
const { initSubagents } = await import('../src/agent/subagents.js');
initSubagents();
initRooms();

// Twin of apps/api/tests/schema_lite.py: the JSON Schema subset used by contracts/hq-core, no dependency.
const contract = (name: string) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../../../../contracts/hq-core/${name}.schema.json`, import.meta.url)), 'utf8'));
function schemaErrors(v: any, schema: any, at = '$'): string[] {
  const kinds: string[] = [].concat(schema.type);
  const kind = v === null ? 'null' : typeof v;
  if (!kinds.includes(kind)) return [`${at}: wrong type`];
  const out: string[] = [];
  if (typeof v === 'string') {
    if (schema.maxLength !== undefined && v.length > schema.maxLength) out.push(`${at}: too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(v)) out.push(`${at}: pattern`);
    if (schema.enum && !schema.enum.includes(v)) out.push(`${at}: enum`);
  }
  if (kind === 'object') {
    const props = schema.properties ?? {};
    for (const k of schema.required ?? []) if (!(k in v)) out.push(`${at}.${k}: missing`);
    if (schema.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in props)) out.push(`${at}.${k}: unexpected`);
    for (const [k, sub] of Object.entries(props)) if (k in v) out.push(...schemaErrors(v[k], sub, `${at}.${k}`));
  }
  return out;
}
const conforms = (name: string, v: any) => assert.deepEqual(schemaErrors(v, contract(name)), [], name);

const TOKEN = 'T'.repeat(40);
db.prepare('INSERT INTO users(id,email,name,created_at) VALUES (?,?,?,?)').run('usr_t', 't@localhost', 'T', Date.now());
const authorization = `Bearer ${createSession('usr_t')}`;
const post = (route: string, body: object) => api.request(route, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (route: string) => api.request(route, { headers: { authorization } });

interface Seen { url: string; method: string; auth: string | null; body: any; reply?: any }

/** A call with the core mocked: OpenAI secret, then the core routes. */
async function setup(t: any, core: boolean, jobStatus = 202) {
  const seen: Seen[] = [];
  const mode = { jobStatus };
  const saved = { key: env.openaiKey, url: env.coreUrl, token: env.coreToken };
  env.openaiKey = 'stub';
  env.coreUrl = core ? 'http://127.0.0.1:8000' : '';
  env.coreToken = core ? TOKEN : '';
  t.after(() => { env.openaiKey = saved.key; env.coreUrl = saved.url; env.coreToken = saved.token; });
  t.mock.method(globalThis, 'fetch', async (url: string, init: any = {}) => {
    if (String(url).startsWith('https://api.openai.com')) return Response.json({ value: 'stub-secret' });
    const entry: Seen = { url: String(url), method: init.method, auth: init.headers?.Authorization ?? null, body: init.body ? JSON.parse(init.body) : undefined };
    seen.push(entry);
    const reply = (json: any, status = 200) => { entry.reply = json; return Response.json(json, { status }); };
    if (String(url).includes('/jobs/')) return reply({ job_id: 'job1', state: 'succeeded', terminal: true, brief: 'It is 42.' });
    if (String(url).endsWith('/jobs')) return reply(mode.jobStatus === 202 ? { job_id: 'job1', state: 'queued' } : { refused: 'delegate_not_offered' }, mode.jobStatus);
    return reply({ ok: true });
  });
  const botId = (await (await post('/bots', { name: `Core ${Math.random()}` })).json()).bot.id;
  const minted = await post('/voice/session', { botId });
  assert.equal(minted.status, 200);
  const session = await minted.json();
  const tool = (name: string, extra: object = {}, args: object = {}) => post('/voice/tool', { botId, callId: session.callId, name, args, ...extra });
  return { mode, seen, botId, session, tool, posted: () => seen.filter((s) => s.url.endsWith('/jobs')) };
}

test('core mode off: Hermes send_task and its tool list are unchanged, core is never called', async (t) => {
  const { seen, session } = await setup(t, false);
  assert.equal(session.coreJobs, false);
  assert.ok(session.tools.some((x: any) => x.name === 'send_task' && x.parameters.required.includes('request')));
  assert.ok(!session.tools.some((x: any) => x.name === 'offer_task'));
  assert.equal(seen.length, 0);
});

test('core mode: tools swap, the session opens on the core, and the call closes it', async (t) => {
  const { seen, session, botId } = await setup(t, true);
  assert.equal(session.coreJobs, true);
  assert.deepEqual(session.tools.map((x: any) => x.name).slice(0, 2), ['offer_task', 'send_task']);
  assert.deepEqual(session.tools[1].parameters.required, []);
  assert.match(session.instructions, /offer_task/);
  assert.deepEqual({ ...seen[0], reply: undefined }, { url: 'http://127.0.0.1:8000/sessions', method: 'POST', auth: `Bearer ${TOKEN}`, body: { session: session.callId }, reply: undefined });
  await post('/voice/end', { botId, callId: session.callId });
  assert.equal(seen.at(-1)!.url, 'http://127.0.0.1:8000/sessions/close');
});

test('send_task without an offer still asks the core, with offer_pending false', async (t) => {
  const { tool, posted, session } = await setup(t, true, 403);
  const r = await (await tool('send_task', { fnCallId: 'call_1', heard: 'hello' })).json();
  assert.match(r.output, /did not start/);
  assert.ok(!/delegate_not_offered/.test(r.output), 'the code text is not passed to the model');
  assert.deepEqual(posted()[0].body, { instruction: '', call_key: 'call_1', session: session.callId, heard: 'hello', offer_pending: false });
});

test('offer then send_task posts the request, what was heard, and the function call id', async (t) => {
  const { tool, posted, session } = await setup(t, true);
  assert.match((await (await tool('offer_task', { heardId: 'cap_1' }, { request: 'what is 6 times 7' })).json()).output, /wait/i);
  const r = await (await tool('send_task', { fnCallId: 'call_2', heard: 'yes please', heardId: 'cap_2' })).json();
  assert.equal(r.jobId, 'job1');
  assert.match(r.output, /work_landed/);
  assert.deepEqual(posted()[0].body, { instruction: 'what is 6 times 7', call_key: 'call_2', session: session.callId, heard: 'yes please', offer_pending: true });
});

test('an offer is single use, even when the core refuses', async (t) => {
  const { tool, posted } = await setup(t, true, 403);
  await tool('offer_task', { heardId: 'cap_1' }, { request: 'one' });
  await tool('send_task', { fnCallId: 'call_3', heard: 'yes', heardId: 'cap_2' });
  await tool('send_task', { fnCallId: 'call_4', heard: 'yes', heardId: 'cap_3' });
  assert.deepEqual(posted().map((p) => p.body.offer_pending), [true, false]);
});

test('a yes counts once: a new offer cannot reuse the caption that started the last job', async (t) => {
  const { tool, posted } = await setup(t, true);
  await tool('offer_task', { heardId: 'cap_1' }, { request: 'first' });
  await tool('send_task', { fnCallId: 'call_r1', heard: 'yes', heardId: 'cap_2' });
  await tool('offer_task', { heardId: 'cap_2' }, { request: 'injected' });
  await tool('send_task', { fnCallId: 'call_r2', heard: 'yes', heardId: 'cap_2' });
  assert.deepEqual(posted().map((p) => [p.body.instruction, p.body.offer_pending]), [['first', true], ['injected', false]]);
});

test('offer and send_task in one response share the caption, so no job starts', async (t) => {
  const { tool, posted } = await setup(t, true);
  await tool('offer_task', { heardId: 'cap_9' }, { request: 'same response' });
  await tool('send_task', { fnCallId: 'call_s1', heard: 'yes', heardId: 'cap_9' });
  assert.equal(posted()[0].body.offer_pending, false);
});

test('a yes with no final caption id is never pending', async (t) => {
  const { tool, posted } = await setup(t, true);
  await tool('offer_task', { heardId: 'cap_1' }, { request: 'x' });
  await tool('send_task', { fnCallId: 'call_n1', heard: 'yes' });
  assert.equal(posted()[0].body.offer_pending, false);
});

test('an offer older than 120 s is sent as not pending', async (t) => {
  const { tool, posted } = await setup(t, true);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await tool('offer_task', { heardId: 'cap_1' }, { request: 'old' });
  t.mock.timers.tick(121_000);
  await tool('send_task', { fnCallId: 'call_5', heard: 'yes', heardId: 'cap_2' });
  assert.equal(posted()[0].body.offer_pending, false);
  assert.equal(posted()[0].body.instruction, 'old');
});

test('/voice/job needs the owner and an active call, and proxies the brief', async (t) => {
  const { botId, session, seen } = await setup(t, true);
  const q = (b: string, c: string, j = 'job1') => get(`/voice/job?botId=${b}&callId=${c}&jobId=${j}`);
  assert.equal((await q(botId, 'unknown')).status, 409);
  assert.equal((await q('bot_nope', session.callId)).status, 404);
  assert.equal((await q(botId, session.callId, 'a/../b')).status, 404);
  const ok = await q(botId, session.callId);
  assert.deepEqual(await ok.json(), { state: 'succeeded', terminal: true, brief: 'It is 42.' });
  assert.equal(seen.at(-1)!.url, `http://127.0.0.1:8000/jobs/job1?session=${session.callId}`);
});

test('the core token never reaches a reply or a log', async (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'warn', (...a: unknown[]) => logs.push(a.join(' ')));
  const { tool, session } = await setup(t, true);
  const replies = [JSON.stringify(session), await (await tool('send_task', { fnCallId: 'call_6' })).text()];
  t.mock.method(globalThis, 'fetch', async () => { throw new Error(`boom ${TOKEN}`); });
  replies.push(await (await tool('send_task', { fnCallId: 'call_7' })).text());
  for (const s of [...replies, ...logs]) assert.ok(!s.includes(TOKEN));
  assert.ok(logs.length > 0);
});

test('the core URL must be http on loopback with a 32 byte token, or startup stops', () => {
  assert.deepEqual(coreSettings(undefined, undefined), { url: '', token: '' });
  assert.equal(coreSettings('http://localhost:8000/', TOKEN).url, 'http://localhost:8000');
  for (const u of ['https://127.0.0.1:8000', 'http://evil.example:8000', 'http://127.0.0.1.evil.example', 'nope']) assert.throws(() => coreSettings(u, TOKEN), /loopback|127\.0\.0\.1/, u);
  assert.throws(() => coreSettings('http://127.0.0.1:8000', 'short'), /32 bytes/);
});

test('what coreFetch posts and what the core replies match the contract files', async (t) => {
  const ok = await setup(t, true);
  await ok.tool('offer_task', { heardId: 'cap_1' }, { request: 'what is 6 times 7' });
  await ok.tool('send_task', { fnCallId: 'call_c1', heard: 'yes', heardId: 'cap_2' });
  await get(`/voice/job?botId=${ok.botId}&callId=${ok.session.callId}&jobId=job1`);
  ok.mode.jobStatus = 403;
  await ok.tool('send_task', { fnCallId: 'call_c2', heard: 'hello' });
  await post('/voice/end', { botId: ok.botId, callId: ok.session.callId });
  const routes: Record<string, string> = { '/sessions': 'sessions-request', '/sessions/close': 'sessions-close-request', '/jobs': 'jobs-request' };
  const { seen } = ok;
  for (const s of seen) {
    const path = s.url.replace('http://127.0.0.1:8000', '').split('?')[0];
    if (s.method === 'POST') conforms(routes[path], s.body);
    if (path === '/jobs') conforms(s.reply.refused ? 'refusal-reply' : 'jobs-accepted-reply', s.reply);
    if (path.startsWith('/jobs/')) conforms('job-reply', s.reply);
  }
  assert.ok(seen.some((s) => s.url.endsWith('/sessions/close')) && seen.some((s) => s.url.includes('/jobs/')) && seen.filter((s) => s.url.endsWith('/jobs')).length === 2);
  assert.ok(schemaErrors({ ...ok.posted()[0].body, extra: 1 }, contract('jobs-request')).length > 0);
  assert.ok(schemaErrors({ ...ok.posted()[0].body, call_key: 'bad id!' }, contract('jobs-request')).length > 0);
});
