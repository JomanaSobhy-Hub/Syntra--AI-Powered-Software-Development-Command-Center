// OpenAI-compatible chat completions client. One client covers OpenAI, Gemini's
// OpenAI-compatible endpoint, OpenRouter, Groq and a local Ollama: only
// NEXUS_BASE_URL and NEXUS_MODEL change.

export class LlmClient {
  constructor(config) {
    this.config = config;
    this.calls = 0;
    this.failures = 0;
    this.lastError = '';
  }

  get live() {
    return Boolean(this.config.apiKey);
  }

  async chat(messages, { json = false, temperature = 0.7, maxTokens } = {}) {
    const { apiKey, baseUrl, model, requestTimeoutMs } = this.config;
    if (!apiKey) throw new Error('no API key configured');

    const payload = {
      model,
      messages,
      temperature,
      max_tokens: maxTokens ?? this.config.maxTokens
    };
    if (json) payload.response_format = { type: 'json_object' };

    const call = async (body) => {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(requestTimeoutMs)
      });
      const raw = await res.text();
      if (!res.ok) {
        const err = new Error(`provider responded ${res.status}: ${raw.slice(0, 300)}`);
        err.status = res.status;
        err.body = raw;
        throw err;
      }
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error('provider returned a body that is not JSON');
      }
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error('provider returned an empty message');
      }
      return content;
    };

    this.calls += 1;
    try {
      return await call(payload);
    } catch (err) {
      // Some compatible servers reject response_format. Retry once without it.
      if (json && err.status === 400 && /response_format/i.test(err.body || '')) {
        const retry = { ...payload };
        delete retry.response_format;
        return await call(retry);
      }
      this.failures += 1;
      throw err;
    }
  }

  // Ask for a JSON object. One repair retry, then the offline fallback.
  async json({ system, user, fallback, temperature = 0.7 }) {
    if (!this.live) return { value: fallback(), source: 'mock', error: 'no API key configured' };
    let lastError = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const suffix = attempt === 1
        ? ''
        : `\n\nYour previous reply was rejected: ${lastError}. Reply with one valid JSON object and nothing else.`;
      try {
        const text = await this.chat(
          [{ role: 'system', content: system }, { role: 'user', content: user + suffix }],
          { json: true, temperature: attempt === 1 ? temperature : 0.2 }
        );
        const parsed = extractJson(text);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { value: parsed, source: 'live' };
        }
        lastError = 'the reply did not contain a JSON object';
      } catch (err) {
        lastError = err.message;
      }
    }
    this.lastError = lastError;
    return { value: fallback(), source: 'mock-fallback', error: lastError };
  }

  async text({ system, user, fallback, temperature = 0.7 }) {
    if (!this.live) return { value: fallback(), source: 'mock', error: 'no API key configured' };
    try {
      const out = await this.chat(
        [{ role: 'system', content: system }, { role: 'user', content: user }],
        { temperature }
      );
      return { value: out.trim(), source: 'live' };
    } catch (err) {
      this.lastError = err.message;
      return { value: fallback(), source: 'mock-fallback', error: err.message };
    }
  }
}

export function extractJson(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const direct = tryParse(raw);
  if (direct) return direct;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    const inner = tryParse(fenced[1].trim());
    if (inner) return inner;
  }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start !== -1 && end > start) {
    const sliced = tryParse(raw.slice(start, end + 1));
    if (sliced) return sliced;
  }
  return null;
}

function tryParse(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}
