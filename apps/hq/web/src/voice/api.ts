import type { VoiceOption } from '@shared/types';
import { hqFetch } from '../lib/auth';

export interface VoiceSession {
  callId: string;
  /** True when send_task creates a core ledger job (offer, then yes, then job notes). */
  coreJobs: boolean;
  clientSecret: string;
  expiresAt: number;
  model: string;
  websocketUrl: string;
  sampleRate: number;
  instructions: string;
  voice: string;
  speed: number;
  language: string;
  tools: unknown[];
  session: Record<string, unknown>;
}

export interface VoiceOptions { voices: VoiceOption[]; languages: { code: string; name: string }[]; speeds: number[] }

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await hqFetch(`/api/voice${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = ((await res.json()) as { error?: string }).error ?? msg; } catch { /* not json */ }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const voiceApi = {
  options: async (): Promise<VoiceOptions & { enabled: boolean }> => {
    const res = await hqFetch('/api/voice/options', { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not check whether voice chat is available.');
    return res.json();
  },
  session: (botId: string) => post<VoiceSession>('/session', { botId }),
  tool: (botId: string, callId: string, name: string, args: unknown, extra?: { heard?: string; heardId?: string; fnCallId?: string }) =>
    post<{ output: string; taskSeq?: number; jobId?: string }>('/tool', { botId, callId, name, args, ...extra }),
  job: async (botId: string, callId: string, jobId: string): Promise<{ state: string; terminal: boolean; brief: string | null }> => {
    const q = new URLSearchParams({ botId, callId, jobId });
    const res = await hqFetch(`/api/voice/job?${q}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
  end: (botId: string, callId: string, transcript: { role: 'user' | 'assistant'; text: string }[], error?: string) => post<{ ok: true }>('/end', { botId, callId, transcript, error }),
  /** Best-effort end on tab close. */
  endOnPageHide: (botId: string, callId: string, transcript: { role: 'user' | 'assistant'; text: string }[]) => {
    const body = JSON.stringify({ botId, callId, transcript });
    // An oversized keepalive body is rejected by the browser, so still close the call in that case.
    void hqFetch('/api/voice/end', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: new Blob([body]).size <= 60_000 ? body : JSON.stringify({ botId, callId }),
    }).catch(() => {});
  },
  async preview(p: { botId: string; voice?: string; speed?: number; language?: string; text?: string }): Promise<Int16Array> {
    const res = await hqFetch('/api/voice/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, codec: 'pcm' }) });
    if (!res.ok) throw new Error('Preview unavailable');
    const buf = await res.arrayBuffer();
    return new Int16Array(buf, 0, buf.byteLength >> 1);
  },
  async transcribe(blob: Blob, language?: string): Promise<string> {
    const fd = new FormData();
    if (language) fd.append('language', language);
    const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
    fd.append('file', blob, `dictation.${ext}`);
    const res = await hqFetch('/api/voice/stt', { method: 'POST', body: fd });
    if (!res.ok) {
      let msg = 'Transcription failed';
      try { msg = ((await res.json()) as { error?: string }).error ?? msg; } catch { /* not json */ }
      throw new Error(msg);
    }
    return ((await res.json()) as { text: string }).text;
  },
};
