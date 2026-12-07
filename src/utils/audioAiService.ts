import type {
  AppLanguage,
  Attendee,
  AttendeeRole,
  MatterSeverity,
  MatterStatus,
  MOM,
  Salutation,
} from '../types/mom';

export type AudioAiProvider = 'gemini' | 'groq' | 'openai';

export interface ProviderMeta {
  id: AudioAiProvider;
  name: string;
  badgeVi: string;
  badgeEn: string;
  descVi: string;
  descEn: string;
  keyUrl: string;
  keyPlaceholder: string;
  defaultModel: string;
  models: Array<{ id: string; label: string }>;
  storageKey: string;
}

export const AUDIO_AI_PROVIDERS: Record<AudioAiProvider, ProviderMeta> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    badgeVi: 'Khuyên dùng • Free tier',
    badgeEn: 'Recommended • Free tier',
    descVi: 'Nghe Tiếng Việt pha Tiếng Anh kỹ thuật cực chuẩn. Vừa gỡ băng, vừa trích xuất MOM.',
    descEn: 'Best accuracy for Vietnamese + technical English. Handles transcription & MOM extraction.',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIzaSy...',
    defaultModel: 'gemini-3.5-flash-lite',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Khuyên dùng • Mới nhất)' },
      { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Chuyên sâu)' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    ],
    storageKey: 'mom_studio_translate_key_gemini',
  },
  groq: {
    id: 'groq',
    name: 'Groq AI (Whisper v3)',
    badgeVi: 'Siêu nhanh • Free tier',
    badgeEn: 'Ultra Fast • Free tier',
    descVi: 'Gỡ băng bằng Whisper Large v3 Turbo cực nhanh + trích xuất MOM bằng Llama 3.3 70B.',
    descEn: 'Blazing-fast Whisper Large v3 Turbo transcription + Llama 3.3 70B MOM extraction.',
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    defaultModel: 'whisper-large-v3-turbo',
    models: [
      { id: 'whisper-large-v3-turbo', label: 'Whisper Large v3 Turbo (Siêu nhanh)' },
      { id: 'whisper-large-v3', label: 'Whisper Large v3 (Chính xác cao)' },
    ],
    storageKey: 'mom_direct_key_groq',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI (Whisper + GPT)',
    badgeVi: 'Ổn định cao',
    badgeEn: 'Enterprise Reliable',
    descVi: 'Gỡ băng bằng OpenAI Whisper / GPT-4o Transcribe + trích xuất MOM bằng GPT-4o-mini.',
    descEn: 'Reliable OpenAI Whisper transcription + GPT-4o-mini structured MOM extraction.',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-...',
    defaultModel: 'whisper-1',
    models: [
      { id: 'whisper-1', label: 'Whisper-1 (Chuẩn, hỗ trợ mốc thời gian)' },
      { id: 'gpt-4o-mini-transcribe', label: 'GPT-4o-mini Transcribe (Mới)' },
    ],
    storageKey: 'mom_studio_translate_key_openai',
  },
};

export function getSavedApiKey(provider: AudioAiProvider): string {
  return localStorage.getItem(AUDIO_AI_PROVIDERS[provider].storageKey) || '';
}

export function saveApiKey(provider: AudioAiProvider, key: string): void {
  const trimmed = key.trim();
  const storageKey = AUDIO_AI_PROVIDERS[provider].storageKey;
  if (trimmed) {
    localStorage.setItem(storageKey, trimmed);
  } else {
    localStorage.removeItem(storageKey);
  }
}

/**
 * Fetches live Gemini models available for the user's API key (generateContent-capable)
 * so the app stays future-proof as Google rotates model IDs.
 */
export async function fetchAvailableGeminiModels(
  apiKey: string,
): Promise<Array<{ id: string; label: string }>> {
  const trimmed = apiKey.trim();
  if (!trimmed) return AUDIO_AI_PROVIDERS.gemini.models;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`,
  );
  if (!res.ok) {
    throw new Error(`Gemini Models API (${res.status})`);
  }
  const data = await res.json();
  const rawModels: Array<{
    name?: string;
    displayName?: string;
    supportedGenerationMethods?: string[];
  }> = Array.isArray(data?.models) ? data.models : [];

  const usable = rawModels
    .filter(
      (m) =>
        typeof m.name === 'string' &&
        m.name.includes('gemini') &&
        !m.name.includes('embedding') &&
        !m.name.includes('tts') &&
        !m.name.includes('imagen') &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent'),
    )
    .map((m) => {
      const id = m.name!.replace(/^models\//, '');
      return {
        id,
        label: m.displayName ? `${m.displayName} (${id})` : id,
      };
    });

  // Sort newest / flash-lite models first
  usable.sort((a, b) => {
    const score = (id: string) => {
      if (id === 'gemini-3.5-flash-lite') return 100;
      if (id.includes('3.5-flash')) return 95;
      if (id.includes('3.0-flash') || id.includes('3-flash')) return 90;
      if (id.includes('flash-lite')) return 80;
      if (id.includes('flash')) return 70;
      if (id.includes('pro')) return 60;
      return 10;
    };
    return score(b.id) - score(a.id) || b.id.localeCompare(a.id);
  });

  return usable.length > 0 ? usable : AUDIO_AI_PROVIDERS.gemini.models;
}

/**
 * Calls Gemini generateContent with automatic fallback to `gemini-3.5-flash-lite`
 * or the first live available Flash model if the chosen model returns 404.
 */
async function callGeminiWithFallback(
  preferredModel: string,
  apiKey: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const attempt = async (modelId: string) => {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelId,
      )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    return res;
  };

  let res = await attempt(preferredModel);

  if (res.status === 404) {
    // Try gemini-3.5-flash-lite first, then query live models list
    const fallbackCandidates: string[] = [];
    if (preferredModel !== 'gemini-3.5-flash-lite') {
      fallbackCandidates.push('gemini-3.5-flash-lite');
    }
    try {
      const liveModels = await fetchAvailableGeminiModels(apiKey);
      for (const m of liveModels) {
        if (m.id !== preferredModel && !fallbackCandidates.includes(m.id)) {
          fallbackCandidates.push(m.id);
        }
      }
    } catch {
      // Ignore model list errors; fall through to static candidates
    }

    for (const candidate of fallbackCandidates.slice(0, 3)) {
      const retryRes = await attempt(candidate);
      if (retryRes.ok) {
        return (await retryRes.json()) as Record<string, unknown>;
      }
      res = retryRes;
      if (retryRes.status !== 404) break;
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API (${res.status}): ${errText.slice(0, 260)}`);
  }

  return (await res.json()) as Record<string, unknown>;
}

export interface TranscribeOptions {
  provider: AudioAiProvider;
  apiKey: string;
  model: string;
  languageHint: 'auto' | 'vi' | 'en';
  includeTimestampsAndSpeakers: boolean;
  onProgress?: (statusText: string, percent: number) => void;
}

export interface ExtractedAttendeeSuggestion {
  company: string;
  salutation: Salutation;
  name: string;
  position: string;
  role: AttendeeRole;
}

export interface ExtractedMatterSuggestion {
  scope: string;
  severity: MatterSeverity;
  pic: string;
  status: MatterStatus;
  dueDateOffsetDays: number;
  content: string;
}

export interface ExtractedMomDraft {
  suggestedTitle: string;
  suggestedLocation: string;
  suggestedObjective: string;
  suggestedAttendees: ExtractedAttendeeSuggestion[];
  suggestedMatters: ExtractedMatterSuggestion[];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const comma = dataUrl.indexOf(',');
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio file'));
    reader.readAsDataURL(blob);
  });
}

function formatSecTimestamp(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function encodeWav16kMono(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // linear PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Splits large audio files (> limit) into clean 16kHz Mono WAV chunks (~7 min / ~13MB each)
 * directly in the browser using Web Audio API — zero server needed!
 */
async function splitAudioIntoChunks(
  file: Blob,
  chunkDurationSec = 420,
): Promise<Array<{ blob: Blob; offsetSec: number; mimeType: string; fileName: string }>> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const totalDuration = decoded.duration;
    const chunks: Array<{ blob: Blob; offsetSec: number; mimeType: string; fileName: string }> = [];

    // Mix down & resample using OfflineAudioContext per chunk so memory stays low
    for (let startSec = 0; startSec < totalDuration; startSec += chunkDurationSec) {
      const dur = Math.min(chunkDurationSec, totalDuration - startSec);
      if (dur < 0.3) break;

      const frameCount = Math.ceil(dur * targetRate);
      const offline = new OfflineAudioContext(1, frameCount, targetRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0, startSec, dur);
      const rendered = await offline.startRendering();
      const wavBlob = encodeWav16kMono(rendered.getChannelData(0), targetRate);
      chunks.push({
        blob: wavBlob,
        offsetSec: startSec,
        mimeType: 'audio/wav',
        fileName: `chunk_${chunks.length + 1}.wav`,
      });
    }

    return chunks;
  } finally {
    await audioCtx.close();
  }
}

function guessAudioMimeType(file: File | Blob, fileName: string): string {
  if (file.type && file.type.startsWith('audio/')) return file.type;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    flac: 'audio/flac',
    aac: 'audio/aac',
  };
  return map[ext] || 'audio/mpeg';
}

async function transcribeChunkGemini(
  blob: Blob,
  mimeType: string,
  offsetSec: number,
  options: TranscribeOptions,
): Promise<string> {
  const base64 = await blobToBase64(blob);
  const langInstruction =
    options.languageHint === 'vi'
      ? 'Primary language is Vietnamese (may include English technical/business terms — keep technical terms accurate).'
      : options.languageHint === 'en'
        ? 'Primary language is English.'
        : 'Auto-detect language (often Vietnamese mixed with English technical terms — preserve exact terms accurately).';

  const formatInstruction = options.includeTimestampsAndSpeakers
    ? `Format each speaker turn cleanly on a new line as:
[MM:SS] Speaker 1: <verbatim text>
[MM:SS] Speaker 2: <verbatim text>
Use accurate relative timestamps starting from [00:00].`
    : 'Output clean, well-punctuated paragraphs of the verbatim transcript without extra commentary.';

  const prompt = `Transcribe this meeting audio recording accurately and completely.
${langInstruction}
${formatInstruction}
Rules:
- Transcribe faithfully without summarizing or omitting details, numbers, dates, names, or action items.
- Do NOT add intro/outro text like "Here is the transcript". Output ONLY the transcript text.`;

  const data = (await callGeminiWithFallback(options.model, options.apiKey, {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
    },
  })) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };

  let text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  text = text.trim();

  // Shift [MM:SS] timestamps when processing chunk > 0
  if (offsetSec > 0 && text) {
    text = text.replace(/\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]/g, (_m, a, b, c) => {
      const localSec = c !== undefined ? Number(a) * 3600 + Number(b) * 60 + Number(c) : Number(a) * 60 + Number(b);
      return `[${formatSecTimestamp(offsetSec + localSec)}]`;
    });
  }

  return text;
}

async function transcribeChunkWhisper(
  blob: Blob,
  fileName: string,
  offsetSec: number,
  options: TranscribeOptions,
): Promise<string> {
  const endpoint =
    options.provider === 'groq'
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions';

  const form = new FormData();
  form.append('file', blob, fileName);
  form.append('model', options.model);

  const supportsVerbose = options.model !== 'gpt-4o-mini-transcribe';
  if (options.includeTimestampsAndSpeakers && supportsVerbose) {
    form.append('response_format', 'verbose_json');
  } else {
    form.append('response_format', 'json');
  }

  if (options.languageHint !== 'auto') {
    form.append('language', options.languageHint);
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey.trim()}`,
    },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${options.provider.toUpperCase()} API (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = await res.json();

  if (Array.isArray(data?.segments) && data.segments.length > 0 && options.includeTimestampsAndSpeakers) {
    return data.segments
      .map((seg: { start?: number; text?: string }) => {
        const ts = formatSecTimestamp(offsetSec + (seg.start || 0));
        return `[${ts}] ${(seg.text || '').trim()}`;
      })
      .filter((line: string) => line.length > 8)
      .join('\n');
  }

  const rawText = (data?.text || '').trim();
  if (offsetSec > 0 && rawText && options.includeTimestampsAndSpeakers) {
    return `[${formatSecTimestamp(offsetSec)}] ${rawText}`;
  }
  return rawText;
}

/**
 * Main entry: Transcribe an audio file into a clean Raw Transcript.
 * Automatically splits large audio files in-browser when needed!
 */
export async function transcribeAudioFile(
  file: File,
  options: TranscribeOptions,
  uiLang: AppLanguage,
): Promise<string> {
  if (!options.apiKey.trim()) {
    throw new Error(
      uiLang === 'vi' ? 'Vui lòng nhập API Key trước khi gỡ băng.' : 'Please enter an API Key first.',
    );
  }

  const maxDirectBytes = options.provider === 'gemini' ? 16 * 1024 * 1024 : 23 * 1024 * 1024;
  const mimeType = guessAudioMimeType(file, file.name);

  let chunks: Array<{ blob: Blob; offsetSec: number; mimeType: string; fileName: string }>;

  if (file.size <= maxDirectBytes) {
    options.onProgress?.(
      uiLang === 'vi' ? 'Đang gửi file ghi âm tới AI...' : 'Uploading audio to AI...',
      20,
    );
    chunks = [{ blob: file, offsetSec: 0, mimeType, fileName: file.name || 'meeting.mp3' }];
  } else {
    options.onProgress?.(
      uiLang === 'vi'
        ? 'File dài (>16MB) — đang tự động chia nhỏ thành các đoạn tối ưu...'
        : 'Large audio file — splitting into optimal chunks...',
      10,
    );
    chunks = await splitAudioIntoChunks(file, 420);
  }

  const parts: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const pct = Math.round(15 + ((i + 0.3) / chunks.length) * 80);
    options.onProgress?.(
      chunks.length > 1
        ? uiLang === 'vi'
          ? `Đang chuyển đổi đoạn ${i + 1} / ${chunks.length}...`
          : `Transcribing chunk ${i + 1} / ${chunks.length}...`
        : uiLang === 'vi'
          ? 'AI đang phân tích giọng nói thành văn bản...'
          : 'AI is transcribing meeting audio...',
      pct,
    );

    const text =
      options.provider === 'gemini'
        ? await transcribeChunkGemini(c.blob, c.mimeType, c.offsetSec, options)
        : await transcribeChunkWhisper(c.blob, c.fileName, c.offsetSec, options);

    if (text.trim()) parts.push(text.trim());
  }

  options.onProgress?.(uiLang === 'vi' ? 'Hoàn tất gỡ băng!' : 'Transcription complete!', 100);
  return parts.join('\n\n');
}

/**
 * Step 2: Analyze a Raw Transcript into structured MOM fields (Objective, Attendees, Discussed Matters)
 */
export async function extractMomFromTranscript(params: {
  transcript: string;
  mom: MOM;
  existingAttendees: Attendee[];
  provider: AudioAiProvider;
  apiKey: string;
  model: string;
  outputLang: AppLanguage;
}): Promise<ExtractedMomDraft> {
  const { transcript, mom, existingAttendees, provider, apiKey, model, outputLang } = params;
  if (!apiKey.trim()) {
    throw new Error(outputLang === 'vi' ? 'Vui lòng nhập API Key để phân tích.' : 'Please enter an API Key.');
  }
  if (!transcript.trim()) {
    throw new Error(outputLang === 'vi' ? 'Chưa có nội dung Raw Transcript.' : 'Transcript is empty.');
  }

  const attendeeContext = existingAttendees.length
    ? existingAttendees.map((a) => `${a.salutation} ${a.name} (${a.company} - ${a.position})`).join('; ')
    : 'None listed yet';

  const langLabel = outputLang === 'vi' ? 'Vietnamese (keep technical terms accurate)' : 'professional business English';

  const systemPrompt = `You are a senior Project Manager & Executive Secretary specializing in engineering and business Minutes of Meeting (MOM).
Analyze the raw meeting transcript and extract structured MOM data in ${langLabel}.
Return ONLY a valid JSON object matching this exact schema:
{
  "suggestedTitle": "Concise professional meeting title (empty string if current title is already clear)",
  "suggestedLocation": "Meeting location/platform if mentioned, else empty string",
  "suggestedObjective": "2-3 sentence executive summary of the meeting's purpose and key outcomes",
  "suggestedAttendees": [
    {
      "company": "Company or team name (use 'General' if unclear)",
      "salutation": "Mr." | "Ms." | "Mrs." | "Dr." | "Eng.",
      "name": "Person name mentioned in transcript",
      "position": "Role/position if mentioned else empty string",
      "role": "Chair" | "Secretary" | "Attendee"
    }
  ],
  "suggestedMatters": [
    {
      "scope": "Responsible company/department/topic group (prefer matching attendee companies)",
      "severity": "INFO" | "LOW" | "MEDIUM" | "HIGH",
      "pic": "Person in Charge name, or 'All', or 'Not defined'",
      "status": "OPEN" | "PENDING" | "CLOSED",
      "dueDateOffsetDays": 7,
      "content": "Clear, actionable description of the discussed point, decision, or action item (use concise bullet lines with '- ' when helpful)"
    }
  ]
}
Rules:
- Group related discussion points into crisp, well-structured matters (typically 3 to 12 items depending on meeting length).
- Use HIGH severity for critical blockers/deadlines, MEDIUM for standard action items, LOW for minor follow-ups, INFO for pure announcements/decisions already closed.
- Use OPEN for action items assigned to be done, PENDING for items waiting on external input/approval, CLOSED for completed or informational items.
- Do not invent fake attendees who were never mentioned.`;

  const userPrompt = `Current MOM Context:
- Project: ${mom.project || 'N/A'}
- Current Title: ${mom.title || 'N/A'}
- Meeting Date: ${mom.meetingDate}
- Existing Attendees: ${attendeeContext}

RAW MEETING TRANSCRIPT:
${transcript.slice(0, 120000)}`;

  let rawJsonText = '';

  if (provider === 'gemini') {
    const geminiModel = model.startsWith('gemini') ? model : 'gemini-3.5-flash-lite';
    const data = (await callGeminiWithFallback(geminiModel, apiKey, {
      contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    })) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  } else {
    const endpoint =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const chatModel = provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: chatModel,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`${provider.toUpperCase()} API (${res.status}): ${errText.slice(0, 220)}`);
    }
    const data = await res.json();
    rawJsonText = data?.choices?.[0]?.message?.content || '{}';
  }

  const cleaned = rawJsonText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);

  const validSev = new Set<MatterSeverity>(['INFO', 'LOW', 'MEDIUM', 'HIGH']);
  const validStatus = new Set<MatterStatus>(['OPEN', 'PENDING', 'CLOSED']);
  const validSal = new Set<Salutation>(['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Eng.']);
  const validRole = new Set<AttendeeRole>(['Chair', 'Secretary', 'Attendee', 'Optional', 'Absent']);

  return {
    suggestedTitle: typeof parsed.suggestedTitle === 'string' ? parsed.suggestedTitle.trim() : '',
    suggestedLocation: typeof parsed.suggestedLocation === 'string' ? parsed.suggestedLocation.trim() : '',
    suggestedObjective: typeof parsed.suggestedObjective === 'string' ? parsed.suggestedObjective.trim() : '',
    suggestedAttendees: Array.isArray(parsed.suggestedAttendees)
      ? parsed.suggestedAttendees
          .filter((a: Record<string, unknown>) => typeof a?.name === 'string' && a.name.trim())
          .map((a: Record<string, unknown>) => ({
            company: typeof a.company === 'string' && a.company.trim() ? a.company.trim() : 'General',
            salutation: validSal.has(a.salutation as Salutation) ? (a.salutation as Salutation) : 'Mr.',
            name: String(a.name).trim(),
            position: typeof a.position === 'string' ? a.position.trim() : '',
            role: validRole.has(a.role as AttendeeRole) ? (a.role as AttendeeRole) : 'Attendee',
          }))
      : [],
    suggestedMatters: Array.isArray(parsed.suggestedMatters)
      ? parsed.suggestedMatters
          .filter((m: Record<string, unknown>) => typeof m?.content === 'string' && m.content.trim())
          .map((m: Record<string, unknown>) => ({
            scope: typeof m.scope === 'string' && m.scope.trim() ? m.scope.trim() : 'General',
            severity: validSev.has(m.severity as MatterSeverity) ? (m.severity as MatterSeverity) : 'MEDIUM',
            pic: typeof m.pic === 'string' && m.pic.trim() ? m.pic.trim() : 'Not defined',
            status: validStatus.has(m.status as MatterStatus) ? (m.status as MatterStatus) : 'OPEN',
            dueDateOffsetDays:
              typeof m.dueDateOffsetDays === 'number' && Number.isFinite(m.dueDateOffsetDays)
                ? Math.max(0, Math.min(365, Math.round(m.dueDateOffsetDays)))
                : 7,
            content: String(m.content).trim(),
          }))
      : [],
  };
}
