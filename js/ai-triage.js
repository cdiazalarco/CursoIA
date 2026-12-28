/**
 * Starken Flow — Smart Intake / Triaje Inteligente (100% local)
 * Extrae tarjetas estructuradas desde correos, minutas o mensajes libres
 * detectando números de OF, zonas de Chile, servicio Express/Normal,
 * prioridad, bloqueos y candidatos para delegación a Agente IA.
 */
(function (global) {
  'use strict';

  const ZONE_RULES = [
    { zone: 'Norte', rx: /\b(arica|iquique|antofagasta|calama|copiap[oó]|atacama|coquimbo|la serena|norte)\b/i },
    { zone: 'RM / Central', rx: /\b(santiago|rm|metropolitana|lo espejo|pudahuel|quilicura|maip[uú]|providencia|las condes|central|hub|valpara[ií]so|vi[ñn]a)\b/i },
    { zone: 'Centro-Sur', rx: /\b(rancagua|talca|maule|chill[aá]n|[ñn]uble|concepci[oó]n|b[ií]o[\s-]?b[ií]o|talcahuano|los [aá]ngeles|centro[\s-]?sur)\b/i },
    { zone: 'Sur-Austral', rx: /\b(temuco|araucan[ií]a|valdivia|osorno|puerto montt|chilo[eé]|coyhaique|ays[eé]n|punta arenas|magallanes|sur|austral)\b/i }
  ];

  const PRIORITY_RULES = [
    { priority: 'urgente', rx: /\b(urgente|cr[ií]tic[oa]|emergencia|bloqueante|p0|asap|inmediato|ca[ií]da|detenido|siniestro|hoy mismo)\b/i },
    { priority: 'alta', rx: /\b(alta|prioritari[oa]|importante|p1|ma[ñn]ana|sla|reclamo vip|riesgo|retraso)\b/i },
    { priority: 'baja', rx: /\b(baja|menor|despu[eé]s|p3|mejora futura|cuando se pueda|backlog)\b/i }
  ];

  const SERVICE_RULES = [
    { service: 'Express', rx: /\b(express|prioritario|a[eé]reo|next[\s-]?day|24h)\b/i },
    { service: 'Incidencia', rx: /\b(incidencia|reclamo|extrav[ií]o|da[ñn]o|rezago|merma|demora|devoluci[oó]n|falla|error)\b/i },
    { service: 'TI / API', rx: /\b(api|webhook|integraci[oó]n|app|portal|tracking|wms|erp|tms|sistema|sql|mcp|bot|automatiz)/i },
    { service: 'Red Sucursales', rx: /\b(sucursal|agencia|locker|punto starken|capacidad|turno|bodega|flota|and[eé]n)\b/i }
  ];

  const AGENT_KEYWORDS = /\b(reporte|informe|resumen|validar|cotejar|cruzar|automatiz|script|api|webhook|dashboard|an[aá]lisis|auditor[ií]a|alertar|notificar|conciliar|documentar)\b/i;

  function detectZone(text) {
    for (const r of ZONE_RULES) if (r.rx.test(text)) return r.zone;
    return 'Nacional';
  }

  function detectPriority(text) {
    for (const r of PRIORITY_RULES) if (r.rx.test(text)) return r.priority;
    return 'media';
  }

  function detectService(text) {
    for (const r of SERVICE_RULES) if (r.rx.test(text)) return r.service;
    return 'Normal';
  }

  function detectOF(text) {
    const m = text.match(/\b(?:OF[\s#:-]*)?(\d{8,10})\b/i);
    return m ? m[1] : '';
  }

  function detectTags(text, service, priority) {
    const tags = [];
    if (service === 'Express') tags.push('Express');
    if (/\breclamo|vip|cliente\b/i.test(text)) tags.push('Cliente VIP');
    if (/\bfrota|cami[oó]n|ruta|el[eé]ctric/i.test(text)) tags.push('Flota');
    if (/\bapi|tracking|webhook|wms|erp\b/i.test(text)) tags.push('Integración');
    if (/\bsla|sle|vencim/i.test(text)) tags.push('SLA');
    if (/\bcosto|tarifa|factura/i.test(text)) tags.push('Costos');
    if (priority === 'urgente') tags.push('Swarm');
    return [...new Set(tags)].slice(0, 3);
  }

  function detectAssignee(text, users) {
    const lower = text.toLowerCase();
    for (const u of users) {
      const first = u.name.split(' ')[0].toLowerCase();
      if (lower.includes('@' + first) || new RegExp('\\b' + first + '\\b', 'i').test(text)) {
        return u.id;
      }
    }
    return null;
  }

  function cleanLine(line) {
    return line
      .replace(/^[\s\-*•–—\d.)\]]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseIntakeText(rawText, users) {
    if (!rawText || !rawText.trim()) return [];
    const lines = rawText
      .split(/\r?\n|;\s*/)
      .map(cleanLine)
      .filter((l) => l.length >= 6);

    const candidateLines = lines.length ? lines : [rawText.trim()];

    return candidateLines.map((line, idx) => {
      const zone = detectZone(line);
      const priority = detectPriority(line);
      const service = detectService(line);
      const ofNumber = detectOF(line);
      const blocked = /\b(bloquead[oa]|detenid[oa]|esperando aprobaci[oó]n|sin stock|ca[ií]d[oa])\b/i.test(line);
      const suggestAgent = AGENT_KEYWORDS.test(line);
      const assigneeId = detectAssignee(line, users || []);
      const tags = detectTags(line, service, priority);

      let title = line
        .replace(/@\w+/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (title.length > 88) {
        title = title.slice(0, 85).trim() + '…';
      }

      return {
        tempId: 'intake_' + Date.now() + '_' + idx,
        selected: true,
        title: title.charAt(0).toUpperCase() + title.slice(1),
        description: 'Generada desde Triaje Inteligente:\n' + line,
        ofNumber,
        zone,
        service,
        priority,
        blocked,
        blockedReason: blocked ? 'Detectado desde nota de ingreso; requiere desbloqueo.' : '',
        tags,
        assigneeId: assigneeId || (users && users[0] ? users[0].id : null),
        delegatedAgent: suggestAgent ? 'Agente Triaje & Datos' : null,
        agentStatus: suggestAgent ? 'Listo para delegar' : null
      };
    });
  }

  const SAMPLE_NOTES = [
    '- Revisar retraso crítico OF 948312771 en ruta Santiago a Puerto Montt servicio Express @Constanza',
    '- Automatizar alerta webhook de tracking cuando un paquete supere 48h en CD Lo Espejo @Diego',
    '- Validar capacidad de andenes sucursal Concepción antes de Cyber Monday @Matías',
    '- Cruzar reporte de incidencias y mermas zona Norte (Iquique / Antofagasta) para comité semanal @Valentina',
    '- Bloqueado: esperando aprobación legal para nuevo convenio flota eléctrica RM @Camila'
  ].join('\n');

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.AITriage = {
    parseIntakeText,
    SAMPLE_NOTES
  };
})(window);
