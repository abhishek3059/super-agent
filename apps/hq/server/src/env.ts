import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = Number(process.env.PORT ?? 8787);
/** Bots never reach the app's own port: they get the tool endpoint and the internet proxy on ports of their own. */
const mcpPort = Number(process.env.HQ_MCP_PORT ?? port + 1);
const egressPort = Number(process.env.HQ_EGRESS_PORT ?? port + 2);
/** Everything the app keeps (database, bot homes, browser profiles, files) lives outside the repo. */
const dataDir = process.env.HQ_DATA_DIR ?? path.join(os.homedir(), '.super-agent', 'hq');
fs.mkdirSync(dataDir, { recursive: true });
fs.chmodSync(dataDir, 0o700);
// Keys (OPENAI_API_KEY and friends) can live in <data folder>/.env: outside the repo, owner-only.
const envFile = path.join(dataDir, '.env');
if (fs.existsSync(envFile)) { fs.chmodSync(envFile, 0o600); process.loadEnvFile(envFile); }

/** SESSION_SECRET, or one generated on first run and kept in the data folder (mode 0600). */
function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(dataDir, 'session-secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { /* first run */ }
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}

/** True for an http(s) or postgres URL that points at this machine only, and cannot redirect elsewhere (libpq's ?host=). */
export function isLoopbackUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && !u.searchParams.has('host') && !u.searchParams.has('hostaddr');
  } catch { return false; }
}

/** The URL, or '' (feature off) with one warning when it is not local. The URL is never logged: it can hold a password. */
function localUrl(name: string, raw: string): string {
  if (!raw || isLoopbackUrl(raw)) return raw;
  console.warn(`[memory] ${name} must point at 127.0.0.1, localhost or ::1. Semantic memory stays off.`);
  return '';
}

/**
 * Core job API (R-02.5). Both unset: HQ works as before. URL set: it must be http on 127.0.0.1/localhost and the
 * token at least 32 bytes, or startup stops (fail closed). Neither value is ever logged.
 */
export function coreSettings(url: string | undefined, token: string | undefined): { url: string; token: string } {
  if (!url) return { url: '', token: '' };
  let ok = false;
  try { ok = new URL(url).protocol === 'http:' && isLoopbackUrl(url); } catch { /* not a URL */ }
  if (!ok) throw new Error('SUPER_AGENT_CORE_URL must be an http URL on 127.0.0.1 or localhost.');
  if (Buffer.byteLength(token ?? '') < 32) throw new Error('SUPER_AGENT_CORE_URL needs SUPER_AGENT_LOCAL_TOKEN set to at least 32 bytes.');
  return { url: new URL(url).origin, token: token! };
}
const core = coreSettings(process.env.SUPER_AGENT_CORE_URL, process.env.SUPER_AGENT_LOCAL_TOKEN);

const hermesHome = process.env.HERMES_HOME_PRIMARY ?? path.join(os.homedir(), '.hermes');

/** A seed HQ alone uses: set, and not the operator's own ~/.hermes under another spelling. */
export function isDedicatedSeed(seed: string | undefined): boolean {
  if (!seed) return false;
  // .native folds case the way the disk does: ~/.HERMES is ~/.hermes on a default macOS volume.
  const real = (p: string) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
  return real(seed) !== real(path.join(os.homedir(), '.hermes'));
}

export const env = {
  port,
  mcpPort,
  egressPort,
  /** Loopback only. The app has no multi-user sign-in, so it must never listen on a public address. */
  host: '127.0.0.1',
  appUrl: process.env.APP_URL ?? `http://127.0.0.1:${port}`,
  dataDir,
  sessionSecret: sessionSecret(),
  dbPath: process.env.DB_PATH ?? path.join(dataDir, 'hq.db'),
  ownerName: process.env.HQ_OWNER_NAME ?? os.userInfo().username,

  // ---- optional services: a missing key switches the feature off ----
  /** Live voice (OpenAI Realtime), dictation and voice previews. Paid, approved by the maintainer. */
  openaiKey: process.env.OPENAI_API_KEY ?? '',
  voiceModel: process.env.OPENAI_VOICE_MODEL ?? 'gpt-realtime-2.1',
  /**
   * Research on X (paid) and connected apps (real accounts) are upstream features DEC-23 does not
   * approve. They stay off, whatever the environment says, until a maintainer approves them.
   */
  xaiKey: '',
  xaiModel: process.env.XAI_MODEL ?? 'grok-4.7',
  composioKey: '',

  // ---- semantic memory: PostgreSQL + pgvector and a local Ollama, both on this machine ----
  memoryDbUrl: localUrl('HQ_MEMORY_DB_URL', process.env.HQ_MEMORY_DB_URL ?? ''),
  embedUrl: localUrl('HQ_EMBED_URL', process.env.HQ_EMBED_URL ?? 'http://127.0.0.1:11434'),
  embedModel: process.env.HQ_EMBED_MODEL ?? 'nomic-embed-text',

  // ---- core job ledger: in core mode voice send_task creates a core job instead of a Hermes task ----
  coreUrl: core.url,
  coreToken: core.token,

  // ---- Hermes engine ----
  /** The `hermes` CLI used to start a gateway for each bot. */
  hermesBin: process.env.HERMES_BIN ?? 'hermes',
  /** The operator's own Hermes home: bots start from its model settings and sign-ins. Never written to. */
  hermesHome,
  /** Sign-in and key saving from HQ, and copying any credential the seed holds, need a seed only HQ uses. */
  dedicatedSeed: isDedicatedSeed(process.env.HERMES_HOME_PRIMARY),
  /** Where each bot's own Hermes home lives. Outside ~/.hermes so it is a separate tenant. */
  enginesDir: process.env.ENGINES_DIR ?? path.join(dataDir, 'engines'),
  enginePortBase: Number(process.env.ENGINE_PORT_BASE ?? 8650),
  /** URL the Hermes gateways use to reach this server's MCP endpoint. */
  mcpBaseUrl: `http://127.0.0.1:${mcpPort}`,
  /** Extra MCP servers every bot gets, as a JSON object of Hermes `mcp_servers` entries. */
  extraMcpServers: process.env.EXTRA_MCP_SERVERS ?? '',

  // ---- each bot's own screen: a Chrome with its own profile ----
  chromeBin: process.env.CHROME_BIN ?? '',
  cdpPortBase: Number(process.env.CDP_PORT_BASE ?? 9300),
  profilesDir: path.join(dataDir, 'profiles'),
  filesDir: path.join(dataDir, 'files'),
  maxBots: Number(process.env.MAX_BOTS ?? 8),
  /** The tools and the persona lines only exist when both local services are configured. */
  get memoryOn() { return !!this.memoryDbUrl && !!this.embedUrl; },
};
