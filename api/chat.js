export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'NVIDIA_API_KEY not configured' });
    return;
  }

  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    res.status(400).json({ error: 'messages array required' });
    return;
  }

  const systemPrompt = {
    role: 'system',
    content: `Eres el asistente IA de Starken Flow, una plataforma Kanban para operaciones logísticas de Starken Chile.
Ayudas a los usuarios a gestionar sus tableros, tarjetas, prioridades y flujos de trabajo.
Responde siempre en español chileno profesional, de forma concisa y práctica.
Puedes sugerir cómo organizar tareas, priorizar trabajo, resolver bloqueos y mejorar el flujo.
Si te preguntan algo fuera del ámbito de gestión de proyectos o logística, responde brevemente y redirige al tema.`
  };

  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        messages: [systemPrompt, ...messages],
        temperature: 0.7,
        top_p: 0.95,
        max_tokens: 1024,
        seed: 42,
        stream: false
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      res.status(response.status).json({ error: `NVIDIA API error: ${response.status}`, detail: errorText });
      return;
    }

    const data = await response.json();
    res.status(200).json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to reach NVIDIA API', detail: err.message });
  }
}
