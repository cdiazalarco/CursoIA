# Starken Flow — Torre de Control Kanban

Plataforma digital Kanban web **local-first** de alto impacto para operaciones, logística y proyectos digitales **Starken Chile**.

## ✨ Características

- **3 tableros operativos** precargados: Operaciones & Despachos, Plataforma Digital & TI, Soporte & Reclamos VIP
- **Motor Kanban** con Fractional Indexing O(1), Drag & Drop fluido, Undo/Redo (Ctrl+Z)
- **Métricas de flujo ProKanban**: Cycle Time (p50/p85/p95), WIP, SLE, Throughput
- **Monte Carlo**: simulaciones de pronóstico (5.000 corridas)
- **Triaje Inteligente IA**: parsea correos/minutas y genera tarjetas con prioridad, zona y responsable
- **Reglas de automatización**: triggers por evento con acciones configurables
- **Vistas**: Tablero Kanban con swimlanes, Vista Tabla, Analítica (CFD/histogramas), Reglas & Eventos
- **UX/UI de alto impacto**: tema claro/oscuro, WCAG 2.2 AA, Command Palette (Ctrl+K), atajos de teclado
- **Supabase Auth + CRUD** opcional (con fallback transparente a localStorage)

## 🚀 Inicio rápido

### Modo local (sin instalación)
```
Doble clic en index.html → funciona directamente en Chrome/Edge
```

### Con Supabase (sincronización en la nube)
1. Crea un proyecto en [supabase.com](https://supabase.com)
2. Ejecuta `sql/migration_001_initial.sql` en el SQL Editor
3. Copia tu **Project URL** y **anon key** desde Settings > API
4. Edita `js/env-config.js` con tus credenciales
5. Despliega en Vercel (ver abajo)

## 📦 Despliegue en Vercel

1. Importa el repositorio desde GitHub (`cdiazalarco/CursoIA`)
2. Framework Preset: **Other** (sitio estático, sin build)
3. Root Directory: `.` (raíz del repo)
4. Output Directory: `.`
5. Build Command: dejar vacío
6. Agrega Environment Variables en Vercel:
   - `SUPABASE_URL` → tu Project URL
   - `SUPABASE_ANON_KEY` → tu clave anon pública

> **Nota**: Como es un sitio estático, las variables de entorno de Vercel no se inyectan automáticamente. Debes editarlas directamente en `js/env-config.js` antes del deploy, o usar un script de build que las reemplace.

## 🗂 Estructura

```
starken-flow/
├── index.html              # Shell principal (ARIA, modales, Command Palette)
├── manifest.json            # PWA manifest
├── vercel.json              # Configuración de despliegue Vercel
├── .env.local.example       # Template de variables de entorno
├── css/
│   └── styles.css           # Sistema de diseño completo (claro + oscuro)
├── js/
│   ├── env-config.js        # Configuración Supabase (URL + key)
│   ├── fractional-index.js  # Claves fraccionarias O(1) para ordering
│   ├── ai-triage.js         # Parser de triaje inteligente
│   ├── seed-data.js         # Datos demo realistas Starken
│   ├── store.js             # Store local-first con event sourcing
│   ├── supabase-client.js   # Cliente Supabase con fallback local
│   ├── auth-ui.js           # UI de autenticación
│   ├── charts.js            # Gráficos SVG (CFD, histogramas, Monte Carlo)
│   ├── dnd.js               # Drag & Drop nativo
│   ├── views.js             # Renderizado de vistas (Kanban, Tabla, Analytics)
│   └── app.js               # Orquestador principal
└── sql/
    └── migration_001_initial.sql  # Esquema Postgres + RLS
```

## 🔐 Supabase: Configuración de Auth

En el panel de Supabase > Authentication > URL Configuration:
- **Site URL**: `https://tu-proyecto.vercel.app`
- **Redirect URLs**: `https://tu-proyecto.vercel.app`

## 📋 Checklist de producción

- [ ] Ejecutar `migration_001_initial.sql` en Supabase SQL Editor
- [ ] Verificar que RLS está habilitado en todas las tablas
- [ ] Configurar Site URL y Redirect URLs en Supabase Auth
- [ ] Editar `js/env-config.js` con las credenciales reales
- [ ] Desplegar en Vercel e importar desde GitHub
- [ ] Probar signup/login desde la URL de producción
- [ ] Crear una tarjeta y verificar que persiste al recargar
- [ ] Verificar tema claro/oscuro y atajos de teclado

## 📄 Licencia

Proyecto interno Starken Chile — Mejora Continua & Transformación Digital
