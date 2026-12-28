/**
 * Starken Flow — Configuración de entorno
 *
 * En desarrollo local:  reemplaza los valores debajo con los de tu .env.local
 * En Vercel:            usa Environment Variables → se inyectan en build time.
 *
 * Para un sitio estático sin build, este archivo se edita manualmente
 * o se reemplaza con un script en el CI/CD de Vercel.
 */
(function (global) {
  'use strict';

  global.__STARKEN_ENV__ = {
    // Dejar vacíos para modo local-only (localStorage).
    // Llenar desde Supabase > Settings > API
    SUPABASE_URL: '',
    SUPABASE_ANON_KEY: ''
  };
})(window);
