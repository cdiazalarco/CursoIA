export const config = { runtime: 'edge' };

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  let body;
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  const { text, provider } = body;
  if (!text) {
    return new Response(JSON.stringify({ error: 'text required' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  // ElevenLabs provider
  if (provider === 'elevenlabs') {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) return new Response(JSON.stringify({ error: 'ELEVENLABS_API_KEY not configured', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    try {
      const voiceId = 'XB0fDUnXU5powFXDhCwa'; // Charlotte - multilingual
      const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`, {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg' },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3 }
        })
      });
      if (!resp.ok) return new Response(JSON.stringify({ error: 'ElevenLabs error', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return new Response(resp.body, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-cache' } });
    } catch {
      return new Response(JSON.stringify({ error: 'ElevenLabs unreachable', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  }

  // OpenAI TTS provider
  if (provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return new Response(JSON.stringify({ error: 'OPENAI_API_KEY not configured', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    try {
      const resp = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'tts-1', input: text, voice: 'nova', response_format: 'mp3' })
      });
      if (!resp.ok) return new Response(JSON.stringify({ error: 'OpenAI TTS error', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return new Response(resp.body, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-cache' } });
    } catch {
      return new Response(JSON.stringify({ error: 'OpenAI unreachable', fallback: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  }

  // Default: signal client to use local premium voice
  return new Response(JSON.stringify({ fallback: true, reason: 'No TTS API key configured. Using local premium voice.' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}
