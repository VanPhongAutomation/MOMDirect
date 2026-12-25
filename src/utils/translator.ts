import type { Attendee, Matter, MOM } from '../types/mom';
import { richTextToPlain } from './richText';

export type TranslateDirection = 'vi-en' | 'en-vi';
export type TranslateEngine = 'free' | 'gemini' | 'openai';

export interface TranslateOptions {
  direction: TranslateDirection;
  engine: TranslateEngine;
  apiKey?: string;
  includeMeetingInfo: boolean;
  includeAttendeePositions: boolean;
  includeMatters: boolean;
  includePhotoCaptions: boolean;
}

export interface TranslatedMomDraft {
  title: string;
  location: string;
  objective: string;
  attendeePositions: Record<string, string>; // attendeeId -> translated position
  matterContents: Record<string, string>; // matterId -> translated content
  photoCaptions: Record<string, string>; // `${matterId}:${photoId}` -> translated caption
}

const textCache = new Map<string, string>();

async function translateSegmentGoogle(text: string, sl: string, tl: string): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
    sl,
  )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Translate HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected Google Translate response');
  }
  return data[0]
    .map((part: unknown[]) => (typeof part?.[0] === 'string' ? part[0] : ''))
    .join('');
}

async function translateSegmentMyMemory(text: string, sl: string, tl: string): Promise<string> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sl}|${tl}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (typeof translated !== 'string' || !translated.trim()) {
    throw new Error('MyMemory empty response');
  }
  return translated;
}

/**
 * Translates a single string while cleanly preserving multi-line structure & bullet prefixes.
 */
export async function translateTextFree(
  rawText: string,
  direction: TranslateDirection,
): Promise<string> {
  const trimmed = rawText.trim();
  if (!trimmed) return rawText;

  const [sl, tl] = direction === 'vi-en' ? ['vi', 'en'] : ['en', 'vi'];
  const cacheKey = `${sl}:${tl}:${trimmed}`;
  const cached = textCache.get(cacheKey);
  if (cached) return cached;

  const lines = rawText.split('\n');
  const translatedLines: string[] = [];

  for (const line of lines) {
    if (!line.trim()) {
      translatedLines.push('');
      continue;
    }

    // Preserve leading whitespace and bullet markers (- , • , * , 1. )
    const match = line.match(/^(\s*(?:[-•*]|\d+[.)])\s+)(.*)$/);
    const prefix = match ? match[1] : '';
    const body = match ? match[2] : line;

    if (!body.trim()) {
      translatedLines.push(line);
      continue;
    }

    let translatedBody = body;
    try {
      translatedBody = await translateSegmentGoogle(body, sl, tl);
    } catch {
      try {
        translatedBody = await translateSegmentMyMemory(body, sl, tl);
      } catch {
        translatedBody = body;
      }
    }

    translatedLines.push(`${prefix}${translatedBody.trim()}`);
  }

  const result = translatedLines.join('\n');
  textCache.set(cacheKey, result);
  return result;
}

async function translateBatchWithGemini(
  items: Record<string, string>,
  direction: TranslateDirection,
  apiKey: string,
): Promise<Record<string, string>> {
  const targetName = direction === 'vi-en' ? 'professional business/engineering English' : 'natural professional Vietnamese';
  const prompt = `You are a senior corporate & industrial engineering translator.
Translate all string values in the JSON object below into ${targetName}.
Rules:
- Keep all JSON keys IDENTICAL.
- Preserve line breaks (\\n), bullet points, project codes, proper names, and technical acronyms (PLC, SCADA, FAT, SAT, HMI, OPC-UA, IP, VLAN, QA/QC, MCC, etc.).
- Output ONLY valid raw JSON (no markdown code fences, no explanation).

Input JSON:
${JSON.stringify(items, null, 2)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      apiKey.trim(),
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
}

async function translateBatchWithOpenAI(
  items: Record<string, string>,
  direction: TranslateDirection,
  apiKey: string,
): Promise<Record<string, string>> {
  const targetName = direction === 'vi-en' ? 'professional business/engineering English' : 'natural professional Vietnamese';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are a senior corporate & engineering translator. Translate every JSON value into ${targetName}. Keep JSON keys identical, preserve line breaks, bullet points, technical acronyms, and proper names. Return valid JSON only.`,
        },
        {
          role: 'user',
          content: JSON.stringify(items),
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content || '{}';
  return JSON.parse(raw);
}

export async function translateMomContent(
  mom: MOM,
  attendees: Attendee[],
  matters: Matter[],
  options: TranslateOptions,
  onProgress?: (completed: number, total: number) => void,
): Promise<TranslatedMomDraft> {
  const draft: TranslatedMomDraft = {
    title: mom.title,
    location: mom.location,
    objective: mom.objective,
    attendeePositions: {},
    matterContents: {},
    photoCaptions: {},
  };

  attendees.forEach((a) => {
    draft.attendeePositions[a.id] = a.position;
  });
  matters.forEach((m) => {
    draft.matterContents[m.id] = richTextToPlain(m.content);
    m.photos?.forEach((p) => {
      if (p.caption) draft.photoCaptions[`${m.id}:${p.id}`] = p.caption;
    });
  });

  // Collect keys to translate
  const payload: Record<string, string> = {};
  if (options.includeMeetingInfo) {
    if (mom.title?.trim()) payload['mom:title'] = mom.title;
    if (mom.location?.trim()) payload['mom:location'] = mom.location;
    if (mom.objective?.trim()) payload['mom:objective'] = mom.objective;
  }
  if (options.includeAttendeePositions) {
    attendees.forEach((a) => {
      if (a.position?.trim()) payload[`att:${a.id}`] = a.position;
    });
  }
  if (options.includeMatters) {
    matters.forEach((m) => {
      const plain = richTextToPlain(m.content);
      if (plain.trim()) payload[`mat:${m.id}`] = plain;
    });
  }
  if (options.includePhotoCaptions) {
    matters.forEach((m) => {
      m.photos?.forEach((p) => {
        if (p.caption?.trim()) payload[`cap:${m.id}:${p.id}`] = p.caption;
      });
    });
  }

  const keys = Object.keys(payload);
  if (keys.length === 0) {
    onProgress?.(1, 1);
    return draft;
  }

  let translatedMap: Record<string, string> = {};

  if (options.engine === 'gemini' && options.apiKey?.trim()) {
    onProgress?.(0, 1);
    translatedMap = await translateBatchWithGemini(payload, options.direction, options.apiKey);
    onProgress?.(1, 1);
  } else if (options.engine === 'openai' && options.apiKey?.trim()) {
    onProgress?.(0, 1);
    translatedMap = await translateBatchWithOpenAI(payload, options.direction, options.apiKey);
    onProgress?.(1, 1);
  } else {
    // Free Instant translation in gentle batches of 2 to avoid rate-limit bursts
    let done = 0;
    onProgress?.(0, keys.length);
    const batchSize = 2;
    for (let i = 0; i < keys.length; i += batchSize) {
      const slice = keys.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (k) => {
          const out = await translateTextFree(payload[k], options.direction);
          done += 1;
          onProgress?.(done, keys.length);
          return [k, out] as const;
        }),
      );
      results.forEach(([k, val]) => {
        translatedMap[k] = val;
      });
      if (i + batchSize < keys.length) {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  }

  // Hydrate draft with translated results
  if (translatedMap['mom:title']) draft.title = translatedMap['mom:title'];
  if (translatedMap['mom:location']) draft.location = translatedMap['mom:location'];
  if (translatedMap['mom:objective']) draft.objective = translatedMap['mom:objective'];

  attendees.forEach((a) => {
    if (translatedMap[`att:${a.id}`]) {
      draft.attendeePositions[a.id] = translatedMap[`att:${a.id}`];
    }
  });

  matters.forEach((m) => {
    if (translatedMap[`mat:${m.id}`]) {
      draft.matterContents[m.id] = translatedMap[`mat:${m.id}`];
    }
    m.photos?.forEach((p) => {
      const capKey = `cap:${m.id}:${p.id}`;
      if (translatedMap[capKey]) {
        draft.photoCaptions[`${m.id}:${p.id}`] = translatedMap[capKey];
      }
    });
  });

  return draft;
}
