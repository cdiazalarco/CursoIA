export const config = { runtime: 'edge' };

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'NVIDIA_API_KEY not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  let body;
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  const { messages } = body;
  if (!messages || !Array.isArray(messages)) {
    return new Response(JSON.stringify({ error: 'messages array required' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  const systemPrompt = {
    role: 'system',
    content: 'Eres el asistente IA de Starken Flow, una plataforma Kanban para operaciones logísticas de Starken Chile. Ayudas a los usuarios a gestionar sus tableros, tarjetas, prioridades y flujos de trabajo. Responde siempre en español chileno profesional, de forma concisa y práctica. Puedes sugerir cómo organizar tareas, priorizar trabajo, resolver bloqueos y mejorar el flujo. Si te preguntan algo fuera del ámbito de gestión de proyectos o logística, responde brevemente y redirige al tema.'
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
        messages: [systemPrompt, ...messages.slice(-6)],
        temperature: 0.7,
        top_p: 0.95,
        max_tokens: 512,
        stream: false,
        chat_template_kwargs: { enable_thinking: false }
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const errorText = await response.text();
      return new Response(JSON.stringify({ error: `NVIDIA API error: ${response.status}`, detail: errorText }), { status: response.status, headers: { 'Content-Type': 'application/json' } });
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') {
      return new Response(JSON.stringify({ error: 'La API de IA tardó demasiado. Intenta de nuevo.' }), { status: 504, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: 'Failed to reach NVIDIA API', detail: err.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
