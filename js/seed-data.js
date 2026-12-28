/**
 * Starken Flow — Datos iniciales realistas para Starken Chile
 * Incluye 3 tableros operativos, usuarios/colaboradores, agentes IA delegables,
 * tarjetas con claves fraccionarias reales, historial de completados para
 * Cycle Time / SLE / Monte Carlo / CFD, y reglas de automatización vivas.
 */
(function (global) {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;

  function daysAgo(days, extraHours) {
    return new Date(Date.now() - days * DAY_MS - (extraHours || 0) * HOUR_MS).toISOString();
  }

  function createSeedState() {
    const FI = global.StarkenFlow.FractionalIndex;

    const users = [
      { id: 'u_con', name: 'Constanza Díaz', role: 'Líder Mejora Continua', initials: 'CD', color: '#008B45', email: 'constanza.diaz@starken.cl' },
      { id: 'u_die', name: 'Diego Morales', role: 'Ingeniería Logística', initials: 'DM', color: '#0E7490', email: 'diego.morales@starken.cl' },
      { id: 'u_val', name: 'Valentina Soto', role: 'Jefa CD Lo Espejo', initials: 'VS', color: '#7C3AED', email: 'valentina.soto@starken.cl' },
      { id: 'u_mat', name: 'Matías Herrera', role: 'Operaciones Regiones', initials: 'MH', color: '#D97706', email: 'matias.herrera@starken.cl' },
      { id: 'u_cam', name: 'Camila Rojas', role: 'Experiencia Cliente VIP', initials: 'CR', color: '#BE185D', email: 'camila.rojas@starken.cl' }
    ];

    const agents = [
      { id: 'Agente Triaje & Datos', desc: 'Clasifica notas, detecta OFs y enriquece contexto operativo' },
      { id: 'Agente Tracking MCP', desc: 'Consulta estados de tracking y alerta desviaciones de SLA' },
      { id: 'Agente Analítica Flujo', desc: 'Genera resúmenes de Cycle Time, WIP y pronósticos Monte Carlo' },
      { id: 'Agente QA & Código', desc: 'Valida contratos API, webhooks y casos de prueba de integración' }
    ];

    const boards = [
      {
        id: 'b_ops',
        name: 'Operaciones & Despachos',
        code: 'OPS',
        subtitle: 'Flujo nacional CD RM ↔ Regiones, flota, sucursales y excepciones',
        sleDays: 7,
        slePercentile: 85,
        icon: 'truck',
        columns: [
          {
            id: 'c_ops_triage',
            name: 'Triaje',
            category: 'backlog',
            wipLimit: 0,
            wipMode: 'soft',
            policy: 'Entrada única (front door). Verificar OF/área, zona y prioridad antes de pasar a Priorizado.',
            color: '#64748B'
          },
          {
            id: 'c_ops_ready',
            name: 'Priorizado',
            category: 'todo',
            wipLimit: 5,
            wipMode: 'soft',
            policy: 'DoR: responsable humano asignado, servicio definido y criterio de éxito claro.',
            color: '#0EA5E9'
          },
          {
            id: 'c_ops_cd',
            name: 'En Gestión CD',
            category: 'in_progress',
            wipLimit: 4,
            wipMode: 'soft',
            policy: 'Máximo 4 iniciativas activas en planta. Si se supera, detener ingresos y hacer swarm.',
            color: '#008B45'
          },
          {
            id: 'c_ops_transit',
            name: 'En Ruta / Ejecución',
            category: 'in_progress',
            wipLimit: 4,
            wipMode: 'hard',
            policy: 'Límite WIP estricto (4). Priorizar tarjetas que superan el 70% del SLE (5 días).',
            color: '#F26522'
          },
          {
            id: 'c_ops_review',
            name: 'Revisión / Excepción',
            category: 'in_progress',
            wipLimit: 3,
            wipMode: 'soft',
            policy: 'Esperando validación de sucursal, cliente o cumplimiento. Etiquetar causa de bloqueo.',
            color: '#EAB308'
          },
          {
            id: 'c_ops_done',
            name: 'Completado',
            category: 'done',
            wipLimit: 0,
            wipMode: 'soft',
            policy: 'DoD: entregado/cerrado con evidencia y cierre en sistema.',
            color: '#10B981'
          }
        ]
      },
      {
        id: 'b_tech',
        name: 'Plataforma Digital & TI',
        code: 'TI',
        subtitle: 'Portal Starken, API Tracking, integraciones Starken PRO y automatización',
        sleDays: 6,
        slePercentile: 85,
        icon: 'cpu',
        columns: [
          { id: 'c_tech_triage', name: 'Triaje TI', category: 'backlog', wipLimit: 0, wipMode: 'soft', policy: 'Requerimientos entrantes de producto y operación.', color: '#64748B' },
          { id: 'c_tech_todo', name: 'Por Hacer', category: 'todo', wipLimit: 5, wipMode: 'soft', policy: 'DoR: spec breve y dependencia identificada.', color: '#0EA5E9' },
          { id: 'c_tech_dev', name: 'En Desarrollo', category: 'in_progress', wipLimit: 4, wipMode: 'soft', policy: 'Pull solo cuando haya capacidad libre.', color: '#008B45' },
          { id: 'c_tech_qa', name: 'Code Review / QA', category: 'in_progress', wipLimit: 3, wipMode: 'soft', policy: 'DoD: tests automáticos y verificación en staging.', color: '#F26522' },
          { id: 'c_tech_done', name: 'Desplegado', category: 'done', wipLimit: 0, wipMode: 'soft', policy: 'En producción con telemetría activa.', color: '#10B981' }
        ]
      },
      {
        id: 'b_vip',
        name: 'Soporte & Reclamos VIP',
        code: 'VIP',
        subtitle: 'Atención prioritaria cuentas Starken PRO, SLAs y recuperación de servicio',
        sleDays: 3,
        slePercentile: 85,
        icon: 'shield',
        columns: [
          { id: 'c_vip_new', name: 'Ingreso', category: 'todo', wipLimit: 6, wipMode: 'soft', policy: 'Clasificar severidad y validar número de OF.', color: '#0EA5E9' },
          { id: 'c_vip_inv', name: 'Investigación', category: 'in_progress', wipLimit: 4, wipMode: 'soft', policy: 'Trazar escaneos en CD origen/destino.', color: '#008B45' },
          { id: 'c_vip_wait', name: 'Esperando Tercero', category: 'in_progress', wipLimit: 3, wipMode: 'soft', policy: 'Seguimiento automático cada 12 horas.', color: '#EAB308' },
          { id: 'c_vip_done', name: 'Resuelto', category: 'done', wipLimit: 0, wipMode: 'soft', policy: 'Confirmación del cliente y registro de causa raíz.', color: '#10B981' }
        ]
      }
    ];

    // Helper para generar claves fraccionarias ordenadas por columna
    const rankMap = {};
    function nextRank(colId) {
      const prev = rankMap[colId] || null;
      const key = FI.generateKeyBetween(prev, null);
      rankMap[colId] = key;
      return key;
    }

    const cards = [
      // === BOARD 1: OPERACIONES & DESPACHOS ===
      {
        id: 'STKN-101', boardId: 'b_ops', columnId: 'c_ops_triage', rank: nextRank('c_ops_triage'),
        title: 'Evaluar refuerzo de turnos nocturnos en andén sur CD Pudahuel',
        description: 'El volumen e-commerce proyectado para enero sube un 18%. Revisar dotación y costos de turnos 22:00–06:00 para sostener salida Express antes de las 07:00.',
        ofNumber: '', zone: 'RM / Central', service: 'Normal', priority: 'media',
        assigneeId: 'u_val', delegatedAgent: 'Agente Analítica Flujo', agentStatus: 'Estimando dotación',
        tags: ['Capacidad', 'Turnos'], blocked: false, blockedReason: '',
        createdAt: daysAgo(2, 4), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(2, 4),
        checklist: [
          { id: 'ck1', text: 'Cruzar histórico de bultos hora por hora', done: true },
          { id: 'ck2', text: 'Validar presupuesto con RRHH', done: false }
        ]
      },
      {
        id: 'STKN-102', boardId: 'b_ops', columnId: 'c_ops_triage', rank: nextRank('c_ops_triage'),
        title: 'Revisar nueva ruta alimentadora express Temuco → Valdivia',
        description: 'Reducir tiempo de tránsito sur conectando directamente en madrugada sin parada intermedia en Osorno.',
        ofNumber: '', zone: 'Sur-Austral', service: 'Express', priority: 'alta',
        assigneeId: 'u_mat', delegatedAgent: null, agentStatus: null,
        tags: ['Rutas', 'Express'], blocked: false, blockedReason: '',
        createdAt: daysAgo(1, 6), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(1, 6),
        checklist: []
      },
      {
        id: 'STKN-103', boardId: 'b_ops', columnId: 'c_ops_ready', rank: nextRank('c_ops_ready'),
        title: 'Estandarizar embalaje reforzado para carga frágil en sucursales RM',
        description: 'Implementar kit único de protección y lista de verificación rápida en mesón para reducir tasa de siniestros.',
        ofNumber: '', zone: 'RM / Central', service: 'Red Sucursales', priority: 'media',
        assigneeId: 'u_con', delegatedAgent: null, agentStatus: null,
        tags: ['Calidad', 'Sucursales'], blocked: false, blockedReason: '',
        createdAt: daysAgo(4, 2), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(2, 1),
        checklist: [
          { id: 'ck3', text: 'Definir SKU de caja y relleno reciclable', done: true },
          { id: 'ck4', text: 'Piloto en 5 sucursales', done: false },
          { id: 'ck5', text: 'Medir variación de merma a 14 días', done: false }
        ]
      },
      {
        id: 'STKN-104', boardId: 'b_ops', columnId: 'c_ops_ready', rank: nextRank('c_ops_ready'),
        title: 'Habilitar retiro rápido QR en lockers estación Metro y retail',
        description: 'Coordinar con equipo digital la señalética y flujo de contingencia cuando un locker alcanza el 100% de ocupación.',
        ofNumber: '', zone: 'RM / Central', service: 'Red Sucursales', priority: 'alta',
        assigneeId: 'u_die', delegatedAgent: 'Agente Triaje & Datos', agentStatus: 'Borrador de SOP listo',
        tags: ['Lockers', 'UX Física'], blocked: false, blockedReason: '',
        createdAt: daysAgo(3, 1), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(1, 8),
        checklist: [
          { id: 'ck6', text: 'Aprobar diseño de señalética', done: true },
          { id: 'ck7', text: 'Configurar redirección automática', done: false }
        ]
      },
      {
        id: 'STKN-105', boardId: 'b_ops', columnId: 'c_ops_cd', rank: nextRank('c_ops_cd'),
        title: 'Calibrar sorter óptico línea 3 — lectura etiquetas térmicas',
        description: 'Aumentó el rechazo por código borroso al 4,2%. Ajustar luminancia y protocolo de impresión en sucursales críticas.',
        ofNumber: '948271034', zone: 'RM / Central', service: 'Normal', priority: 'urgente',
        assigneeId: 'u_val', delegatedAgent: null, agentStatus: null,
        tags: ['Sorter', 'SLA'], blocked: false, blockedReason: '',
        createdAt: daysAgo(6, 5), startedAt: daysAgo(5, 8), completedAt: null, enteredColumnAt: daysAgo(3, 2),
        checklist: [
          { id: 'ck8', text: 'Auditar 200 etiquetas rechazadas', done: true },
          { id: 'ck9', text: 'Limpiar cabezales línea 3', done: true },
          { id: 'ck10', text: 'Validar tasa < 1% por 24h', done: false }
        ]
      },
      {
        id: 'STKN-106', boardId: 'b_ops', columnId: 'c_ops_cd', rank: nextRank('c_ops_cd'),
        title: 'Despacho prioritario lote equipamiento médico Antofagasta',
        description: 'Consolidar 14 bultos con cadena de prioridad Express aérea y confirmación de recepción firmada.',
        ofNumber: '948305118', zone: 'Norte', service: 'Express', priority: 'alta',
        assigneeId: 'u_con', delegatedAgent: 'Agente Tracking MCP', agentStatus: 'Monitoreando escaneos',
        tags: ['Express', 'Cliente VIP'], blocked: false, blockedReason: '',
        createdAt: daysAgo(3, 3), startedAt: daysAgo(2, 6), completedAt: null, enteredColumnAt: daysAgo(1, 3),
        checklist: [
          { id: 'ck11', text: 'Verificar etiquetado prioritario', done: true },
          { id: 'ck12', text: 'Asignar manifiesto aéreo', done: false }
        ]
      },
      {
        id: 'STKN-107', boardId: 'b_ops', columnId: 'c_ops_cd', rank: nextRank('c_ops_cd'),
        title: 'Rebalanceo de jaulas y pallets CD Lo Espejo → Concepción',
        description: 'Liberar saturación del corredor 4 y adelantar consolidación de carga voluminosa hacia Bío-Bío.',
        ofNumber: '', zone: 'Centro-Sur', service: 'Normal', priority: 'media',
        assigneeId: 'u_mat', delegatedAgent: null, agentStatus: null,
        tags: ['Capacidad', 'Flota'], blocked: false, blockedReason: '',
        createdAt: daysAgo(5, 1), startedAt: daysAgo(4, 2), completedAt: null, enteredColumnAt: daysAgo(2, 10),
        checklist: []
      },
      {
        id: 'STKN-108', boardId: 'b_ops', columnId: 'c_ops_transit', rank: nextRank('c_ops_transit'),
        title: 'Seguimiento contingencia climática tramo Osorno → Puerto Montt',
        description: 'Reprogramación preventiva de 3 ramplas por neblina y cierre temporal de acceso. Notificar ETA actualizado a clientes PRO.',
        ofNumber: '948289402', zone: 'Sur-Austral', service: 'Incidencia', priority: 'urgente',
        assigneeId: 'u_con', delegatedAgent: 'Agente Tracking MCP', agentStatus: 'Alertas enviadas (42 OF)',
        tags: ['SLA', 'Swarm'], blocked: true, blockedReason: 'Espera reapertura vial tramo km 980.',
        createdAt: daysAgo(9, 2), startedAt: daysAgo(8, 1), completedAt: null, enteredColumnAt: daysAgo(4, 1),
        checklist: [
          { id: 'ck13', text: 'Identificar OFs Express impactadas', done: true },
          { id: 'ck14', text: 'Activar comunicación proactiva SMS/email', done: true },
          { id: 'ck15', text: 'Confirmar arribo rampla #14', done: false }
        ]
      },
      {
        id: 'STKN-109', boardId: 'b_ops', columnId: 'c_ops_transit', rank: nextRank('c_ops_transit'),
        title: 'Piloto reparto última milla con furgones eléctricos Providencia',
        description: 'Evaluar autonomía real, costo por entrega y tiempo de carga nocturna en 6 unidades eléctricas.',
        ofNumber: '', zone: 'RM / Central', service: 'Red Sucursales', priority: 'alta',
        assigneeId: 'u_die', delegatedAgent: null, agentStatus: null,
        tags: ['Flota', 'Sostenibilidad'], blocked: false, blockedReason: '',
        createdAt: daysAgo(7, 4), startedAt: daysAgo(5, 3), completedAt: null, enteredColumnAt: daysAgo(3, 5),
        checklist: [
          { id: 'ck16', text: 'Instalar telemetría GPS/batería', done: true },
          { id: 'ck17', text: 'Completar semana 1 de rutas', done: true },
          { id: 'ck18', text: 'Comparar costo/OF vs diésel', done: false }
        ]
      },
      {
        id: 'STKN-110', boardId: 'b_ops', columnId: 'c_ops_transit', rank: nextRank('c_ops_transit'),
        title: 'Operativo carga regional Cyber — Iquique y Calama',
        description: 'Doble frecuencia de salida desde Hub Norte para mantener promesa de entrega < 48h.',
        ofNumber: '948294881', zone: 'Norte', service: 'Express', priority: 'alta',
        assigneeId: 'u_mat', delegatedAgent: null, agentStatus: null,
        tags: ['Express', 'Norte'], blocked: false, blockedReason: '',
        createdAt: daysAgo(4, 0), startedAt: daysAgo(3, 1), completedAt: null, enteredColumnAt: daysAgo(2, 0),
        checklist: []
      },
      {
        id: 'STKN-111', boardId: 'b_ops', columnId: 'c_ops_review', rank: nextRank('c_ops_review'),
        title: 'Aprobación tarifa especial transporte refrigerado clientes agro',
        description: 'Propuesta comercial lista; pendiente firma de comité financiero y anexos legales.',
        ofNumber: '', zone: 'Centro-Sur', service: 'Normal', priority: 'media',
        assigneeId: 'u_cam', delegatedAgent: null, agentStatus: null,
        tags: ['Costos', 'Cliente VIP'], blocked: true, blockedReason: 'Esperando visto bueno legal sobre cláusula de seguro.',
        createdAt: daysAgo(10, 5), startedAt: daysAgo(9, 2), completedAt: null, enteredColumnAt: daysAgo(5, 4),
        checklist: [
          { id: 'ck19', text: 'Modelar margen por ruta', done: true },
          { id: 'ck20', text: 'Firma legal', done: false }
        ]
      },
      {
        id: 'STKN-112', boardId: 'b_ops', columnId: 'c_ops_review', rank: nextRank('c_ops_review'),
        title: 'Validar acta de entrega y cierre OF rezagada Punta Arenas',
        description: 'Paquete recuperado en sucursal destino. Falta confirmación telefónica de destinatario.',
        ofNumber: '948210557', zone: 'Sur-Austral', service: 'Incidencia', priority: 'alta',
        assigneeId: 'u_cam', delegatedAgent: null, agentStatus: null,
        tags: ['Incidencia', 'SLA'], blocked: false, blockedReason: '',
        createdAt: daysAgo(6, 2), startedAt: daysAgo(5, 2), completedAt: null, enteredColumnAt: daysAgo(2, 2),
        checklist: []
      },
      {
        id: 'STKN-113', boardId: 'b_ops', columnId: 'c_ops_done', rank: nextRank('c_ops_done'),
        title: 'Apertura nuevo punto de admisión alianza farmacia La Serena',
        description: 'Operativo con impresora térmica, balanza certificada y capacitación inicial al personal.',
        ofNumber: '', zone: 'Norte', service: 'Red Sucursales', priority: 'media',
        assigneeId: 'u_mat', delegatedAgent: null, agentStatus: null,
        tags: ['Sucursales'], blocked: false, blockedReason: '',
        createdAt: daysAgo(12, 3), startedAt: daysAgo(10, 3), completedAt: daysAgo(3, 5), enteredColumnAt: daysAgo(3, 5),
        checklist: [
          { id: 'ck21', text: 'Instalar equipamiento', done: true },
          { id: 'ck22', text: 'Prueba emisión OF', done: true }
        ]
      },
      {
        id: 'STKN-114', boardId: 'b_ops', columnId: 'c_ops_done', rank: nextRank('c_ops_done'),
        title: 'Rediseño señalética de retiro preferencial sucursal Viña del Mar',
        description: 'Redujo tiempo medio de espera en fila de 11 a 5,4 minutos durante horario punta.',
        ofNumber: '', zone: 'RM / Central', service: 'Red Sucursales', priority: 'alta',
        assigneeId: 'u_con', delegatedAgent: null, agentStatus: null,
        tags: ['UX Física', 'Sucursales'], blocked: false, blockedReason: '',
        createdAt: daysAgo(9, 0), startedAt: daysAgo(8, 0), completedAt: daysAgo(2, 2), enteredColumnAt: daysAgo(2, 2),
        checklist: []
      },

      // === BOARD 2: PLATAFORMA DIGITAL & TI ===
      {
        id: 'STKN-201', boardId: 'b_tech', columnId: 'c_tech_triage', rank: nextRank('c_tech_triage'),
        title: 'Exponer servidor MCP de lectura segura de tracking OF para clientes PRO',
        description: 'Permitir que asistentes IA de clientes e-commerce consulten estado de despachos mediante OAuth y scope read-only.',
        ofNumber: '', zone: 'Nacional', service: 'TI / API', priority: 'alta',
        assigneeId: 'u_die', delegatedAgent: 'Agente QA & Código', agentStatus: 'Especificando tools MCP',
        tags: ['MCP', 'Integración'], blocked: false, blockedReason: '',
        createdAt: daysAgo(2, 0), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(2, 0),
        checklist: []
      },
      {
        id: 'STKN-202', boardId: 'b_tech', columnId: 'c_tech_todo', rank: nextRank('c_tech_todo'),
        title: 'Webhook firmado HMAC-SHA256 para eventos "Disponible en Sucursal"',
        description: 'Reemplazar polling legado de tiendas Shopify/VTEX con push firmado y reintentos con exponential backoff.',
        ofNumber: '', zone: 'Nacional', service: 'TI / API', priority: 'urgente',
        assigneeId: 'u_die', delegatedAgent: null, agentStatus: null,
        tags: ['Integración', 'SLA'], blocked: false, blockedReason: '',
        createdAt: daysAgo(4, 3), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(2, 4),
        checklist: [
          { id: 'tk1', text: 'Definir payload JSON v2', done: true },
          { id: 'tk2', text: 'Firmar header X-Starken-Signature', done: false }
        ]
      },
      {
        id: 'STKN-203', boardId: 'b_tech', columnId: 'c_tech_dev', rank: nextRank('c_tech_dev'),
        title: 'Optimizar latencia de búsqueda de OF en Portal Seguimiento (< 120ms)',
        description: 'Agregar índice compuesto en PostgreSQL y caché de lectura para eventos activos en tránsito.',
        ofNumber: '', zone: 'Nacional', service: 'TI / API', priority: 'alta',
        assigneeId: 'u_con', delegatedAgent: 'Agente Analítica Flujo', agentStatus: 'Revisando planes SQL',
        tags: ['Performance', 'Portal'], blocked: false, blockedReason: '',
        createdAt: daysAgo(5, 2), startedAt: daysAgo(4, 1), completedAt: null, enteredColumnAt: daysAgo(3, 0),
        checklist: [
          { id: 'tk3', text: 'Benchmark p95 actual (480ms)', done: true },
          { id: 'tk4', text: 'Desplegar índice en réplica', done: false }
        ]
      },
      {
        id: 'STKN-204', boardId: 'b_tech', columnId: 'c_tech_qa', rank: nextRank('c_tech_qa'),
        title: 'Cumplimiento WCAG 2.2 AA en cotizador web móvil',
        description: 'Asegurar targets mínimos de 24×24px, foco visible no oscurecido y navegación por teclado completa.',
        ofNumber: '', zone: 'Nacional', service: 'TI / API', priority: 'media',
        assigneeId: 'u_con', delegatedAgent: 'Agente QA & Código', agentStatus: 'Auditoría 96% aprobada',
        tags: ['UX', 'Accesibilidad'], blocked: false, blockedReason: '',
        createdAt: daysAgo(7, 0), startedAt: daysAgo(6, 0), completedAt: null, enteredColumnAt: daysAgo(2, 0),
        checklist: []
      },
      {
        id: 'STKN-205', boardId: 'b_tech', columnId: 'c_tech_done', rank: nextRank('c_tech_done'),
        title: 'Sincronización instantánea de prueba de entrega (POD) con foto',
        description: 'Compresión client-side WebP que redujo consumo de datos en PDA de choferes un 62%.',
        ofNumber: '', zone: 'Nacional', service: 'TI / API', priority: 'alta',
        assigneeId: 'u_die', delegatedAgent: null, agentStatus: null,
        tags: ['Mobile', 'Flota'], blocked: false, blockedReason: '',
        createdAt: daysAgo(8, 2), startedAt: daysAgo(7, 1), completedAt: daysAgo(2, 5), enteredColumnAt: daysAgo(2, 5),
        checklist: []
      },

      // === BOARD 3: SOPORTE & RECLAMOS VIP ===
      {
        id: 'STKN-301', boardId: 'b_vip', columnId: 'c_vip_new', rank: nextRank('c_vip_new'),
        title: 'Retraso despacho mayorista retail — 22 OF en espera',
        description: 'Cliente Starken PRO solicita ventana garantizada antes de apertura de tienda mañana 09:00.',
        ofNumber: '948311002', zone: 'RM / Central', service: 'Express', priority: 'urgente',
        assigneeId: 'u_cam', delegatedAgent: 'Agente Tracking MCP', agentStatus: 'Agrupando 22 OF',
        tags: ['Cliente VIP', 'Swarm'], blocked: false, blockedReason: '',
        createdAt: daysAgo(1, 2), startedAt: null, completedAt: null, enteredColumnAt: daysAgo(1, 2),
        checklist: []
      },
      {
        id: 'STKN-302', boardId: 'b_vip', columnId: 'c_vip_inv', rank: nextRank('c_vip_inv'),
        title: 'Verificar escaneo de arribo OF 948277419 en agencia Rancagua',
        description: 'Sin movimiento registrado hace 36 horas; cruzar con registro fotográfico de andén.',
        ofNumber: '948277419', zone: 'Centro-Sur', service: 'Incidencia', priority: 'alta',
        assigneeId: 'u_mat', delegatedAgent: null, agentStatus: null,
        tags: ['Incidencia', 'SLA'], blocked: false, blockedReason: '',
        createdAt: daysAgo(4, 1), startedAt: daysAgo(3, 18), completedAt: null, enteredColumnAt: daysAgo(2, 1),
        checklist: []
      },
      {
        id: 'STKN-303', boardId: 'b_vip', columnId: 'c_vip_wait', rank: nextRank('c_vip_wait'),
        title: 'Reagendar segunda visita domicilio cliente clínica Dental Sur',
        description: 'Destinatario ausente en intento 1; esperando confirmación de horario por WhatsApp.',
        ofNumber: '948265890', zone: 'Sur-Austral', service: 'Normal', priority: 'media',
        assigneeId: 'u_cam', delegatedAgent: null, agentStatus: null,
        tags: ['Cliente VIP'], blocked: true, blockedReason: 'Pendiente respuesta destinatario.',
        createdAt: daysAgo(5, 0), startedAt: daysAgo(4, 2), completedAt: null, enteredColumnAt: daysAgo(2, 8),
        checklist: []
      },
      {
        id: 'STKN-304', boardId: 'b_vip', columnId: 'c_vip_done', rank: nextRank('c_vip_done'),
        title: 'Reposición y nota de crédito caso empaque dañado Concepción',
        description: 'Gestionado en menos de 48h con satisfacción 5/5 en encuesta CSAT.',
        ofNumber: '948244112', zone: 'Centro-Sur', service: 'Incidencia', priority: 'alta',
        assigneeId: 'u_cam', delegatedAgent: null, agentStatus: null,
        tags: ['Cliente VIP'], blocked: false, blockedReason: '',
        createdAt: daysAgo(6, 4), startedAt: daysAgo(6, 0), completedAt: daysAgo(3, 12), enteredColumnAt: daysAgo(3, 12),
        checklist: []
      }
    ];

    // Histórico realista de completados (últimos 56 días) para gráficos de
    // Cycle Time Scatterplot, Throughput semanal, SLE, CFD y Monte Carlo.
    const historicalCompletions = [];
    const sampleTitles = [
      'Ajuste ruta nocturna Maipú–Rancagua', 'Resolución incidencia OF prioritaria',
      'Calibración impresora térmica agencia', 'Cierre reclamo SLA retail',
      'Habilitación nuevo casillero pickup', 'Mejora reporte mermas zona norte',
      'Reasignación flota peak viernes', 'Validación tarifa carga volumen',
      'Optimización despacho Express aéreo', 'Auditoria escaneo arribo CD Sur',
      'Actualización protocolo carga frágil', 'Integración etiqueta ZPL cliente PRO'
    ];
    const zones = ['RM / Central', 'Norte', 'Centro-Sur', 'Sur-Austral', 'Nacional'];
    const cycleSamplesOps = [2, 3, 4, 3, 5, 6, 2, 4, 7, 3, 5, 8, 3, 4, 6, 2, 5, 4, 3, 9, 5, 4, 3, 6, 4, 2, 5, 7, 3, 4, 6, 5, 3, 2, 4, 6, 8, 3, 4, 5, 2, 4];
    cycleSamplesOps.forEach((ct, i) => {
      const daysBack = Math.max(1, 55 - Math.floor((i * 54) / cycleSamplesOps.length));
      historicalCompletions.push({
        id: 'H-OPS-' + (i + 1),
        boardId: 'b_ops',
        title: sampleTitles[i % sampleTitles.length],
        cycleTimeDays: ct,
        completedAt: daysAgo(daysBack, i % 12),
        zone: zones[i % zones.length],
        service: i % 3 === 0 ? 'Express' : i % 4 === 0 ? 'Incidencia' : 'Normal'
      });
    });

    const cycleSamplesTech = [2, 3, 5, 4, 3, 6, 4, 2, 5, 3, 7, 4, 3, 2, 5, 6, 3, 4, 2, 5, 4, 3, 6, 4];
    cycleSamplesTech.forEach((ct, i) => {
      const daysBack = Math.max(1, 55 - Math.floor((i * 54) / cycleSamplesTech.length));
      historicalCompletions.push({
        id: 'H-TI-' + (i + 1),
        boardId: 'b_tech',
        title: sampleTitles[(i + 3) % sampleTitles.length],
        cycleTimeDays: ct,
        completedAt: daysAgo(daysBack, i % 8),
        zone: 'Nacional',
        service: 'TI / API'
      });
    });

    const cycleSamplesVip = [1, 2, 1, 3, 2, 1, 4, 2, 1, 2, 3, 1, 2, 2, 1, 3, 2, 1, 2, 4, 1, 2, 1, 2, 3, 1, 2, 1];
    cycleSamplesVip.forEach((ct, i) => {
      const daysBack = Math.max(1, 55 - Math.floor((i * 54) / cycleSamplesVip.length));
      historicalCompletions.push({
        id: 'H-VIP-' + (i + 1),
        boardId: 'b_vip',
        title: sampleTitles[(i + 5) % sampleTitles.length],
        cycleTimeDays: ct,
        completedAt: daysAgo(daysBack, i % 6),
        zone: zones[i % zones.length],
        service: i % 2 === 0 ? 'Express' : 'Incidencia'
      });
    });

    // Reglas de automatización vivas (se ejecutan al emitir board_events)
    const automationRules = [
      {
        id: 'rule_1',
        name: 'Auto-etiquetar SLA al entrar a En Ruta',
        enabled: true,
        trigger: 'CARD_MOVED',
        conditionField: 'columnId',
        conditionValue: 'c_ops_transit',
        actionType: 'ADD_TAG',
        actionValue: 'En Monitoreo',
        executions: 6
      },
      {
        id: 'rule_2',
        name: 'Priorizar y pedir Swarm cuando se bloquea',
        enabled: true,
        trigger: 'CARD_BLOCKED',
        conditionField: 'priority',
        conditionValue: 'any',
        actionType: 'SET_PRIORITY',
        actionValue: 'urgente',
        executions: 4
      },
      {
        id: 'rule_3',
        name: 'Delegar análisis inicial a Agente Tracking en Express',
        enabled: true,
        trigger: 'CARD_CREATED',
        conditionField: 'service',
        conditionValue: 'Express',
        actionType: 'DELEGATE_AGENT',
        actionValue: 'Agente Tracking MCP',
        executions: 9
      },
      {
        id: 'rule_4',
        name: 'Limpiar bloqueo al completar tarjeta',
        enabled: true,
        trigger: 'CARD_COMPLETED',
        conditionField: 'blocked',
        conditionValue: 'any',
        actionType: 'CLEAR_BLOCKED',
        actionValue: 'true',
        executions: 11
      }
    ];

    // Log inmutable inicial de eventos (Event Sourcing ligero)
    const events = [
      {
        eventId: 'evt_seed_1',
        sequenceNo: 1,
        boardId: 'b_ops',
        cardId: 'STKN-108',
        eventType: 'CARD_BLOCKED',
        actor: 'Constanza Díaz',
        timestamp: daysAgo(1, 14),
        payload: { reason: 'Espera reapertura vial tramo km 980.', ruleApplied: 'rule_2' }
      },
      {
        eventId: 'evt_seed_2',
        sequenceNo: 2,
        boardId: 'b_ops',
        cardId: 'STKN-105',
        eventType: 'CARD_MOVED',
        actor: 'Valentina Soto',
        timestamp: daysAgo(3, 2),
        payload: { from: 'c_ops_ready', to: 'c_ops_cd', rank: cards.find((c) => c.id === 'STKN-105').rank }
      },
      {
        eventId: 'evt_seed_3',
        sequenceNo: 3,
        boardId: 'b_ops',
        cardId: 'STKN-114',
        eventType: 'CARD_COMPLETED',
        actor: 'Constanza Díaz',
        timestamp: daysAgo(2, 2),
        payload: { cycleTimeDays: 6 }
      },
      {
        eventId: 'evt_seed_4',
        sequenceNo: 4,
        boardId: 'b_tech',
        cardId: 'STKN-201',
        eventType: 'AGENT_DELEGATED',
        actor: 'Diego Morales',
        timestamp: daysAgo(1, 9),
        payload: { agent: 'Agente QA & Código', status: 'Especificando tools MCP' }
      },
      {
        eventId: 'evt_seed_5',
        sequenceNo: 5,
        boardId: 'b_vip',
        cardId: 'STKN-301',
        eventType: 'CARD_CREATED',
        actor: 'Camila Rojas',
        timestamp: daysAgo(1, 2),
        payload: { ofNumber: '948311002', service: 'Express', ruleApplied: 'rule_3' }
      }
    ];

    return {
      version: 1,
      seqCounter: events.length,
      cardCounter: 305,
      currentUserId: 'u_con',
      activeBoardId: 'b_ops',
      theme: 'light',
      users,
      agents,
      boards,
      cards,
      historicalCompletions,
      automationRules,
      events
    };
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.SeedData = { createSeedState };
})(window);
