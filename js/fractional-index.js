/**
 * Starken Flow — String-based Fractional Indexing (Rocicorp-style)
 * Evita tanto el antipatrón de índices enteros O(n) como la pérdida
 * de precisión de float64 tras ~53 bisecciones.
 * Todos los movimientos/inserciones son O(1) en almacenamiento.
 */
(function (global) {
  'use strict';

  const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const BASE = DIGITS.length;
  const ZERO = DIGITS[0]; // '0'
  const SMALLEST_INTEGER = 'A' + ZERO.repeat(26);
  const INTEGER_ZERO = 'a' + ZERO;

  function getIntegerLength(head) {
    if (head >= 'a' && head <= 'z') {
      return head.charCodeAt(0) - 'a'.charCodeAt(0) + 2;
    }
    if (head >= 'A' && head <= 'Z') {
      return 'Z'.charCodeAt(0) - head.charCodeAt(0) + 2;
    }
    throw new Error('Cabeza de clave fraccionaria inválida: ' + head);
  }

  function getIntegerPart(key) {
    const len = getIntegerLength(key[0]);
    if (len > key.length) {
      throw new Error('Clave fraccionaria truncada: ' + key);
    }
    return key.slice(0, len);
  }

  function validateOrderKey(key) {
    if (key === SMALLEST_INTEGER) {
      throw new Error('Clave mínima inválida: ' + key);
    }
    const i = getIntegerPart(key);
    const f = key.slice(i.length);
    if (f.slice(-1) === ZERO) {
      throw new Error('Clave fraccionaria con cero final inválido: ' + key);
    }
  }

  function midpoint(a, b) {
    if (b !== null && a >= b) {
      throw new Error('Rango inválido en midpoint: ' + a + ' >= ' + b);
    }
    if (a.slice(-1) === ZERO || (b && b.slice(-1) === ZERO)) {
      throw new Error('Cero final inválido en midpoint');
    }
    if (b) {
      let n = 0;
      while ((a[n] || ZERO) === b[n]) {
        n++;
      }
      if (n > 0) {
        return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
      }
    }
    const digitA = a ? DIGITS.indexOf(a[0]) : 0;
    const digitB = b !== null ? DIGITS.indexOf(b[0]) : BASE;
    if (digitB - digitA > 1) {
      const midDigit = Math.round(0.5 * (digitA + digitB));
      return DIGITS[midDigit];
    }
    if (b && b.length > 1) {
      return b.slice(0, 1);
    }
    return DIGITS[digitA] + midpoint(a.slice(1), null);
  }

  function incrementInteger(x) {
    const head = x[0];
    const digs = x.slice(1).split('');
    let carry = true;
    for (let i = digs.length - 1; carry && i >= 0; i--) {
      const d = DIGITS.indexOf(digs[i]) + 1;
      if (d === BASE) {
        digs[i] = ZERO;
      } else {
        digs[i] = DIGITS[d];
        carry = false;
      }
    }
    if (carry) {
      if (head === 'Z') return 'a0';
      if (head === 'z') return null;
      const h = String.fromCharCode(head.charCodeAt(0) + 1);
      if (h > 'a') {
        digs.push(ZERO);
      } else {
        digs.pop();
      }
      return h + digs.join('');
    }
    return head + digs.join('');
  }

  function decrementInteger(x) {
    const head = x[0];
    const digs = x.slice(1).split('');
    let borrow = true;
    for (let i = digs.length - 1; borrow && i >= 0; i--) {
      const d = DIGITS.indexOf(digs[i]) - 1;
      if (d === -1) {
        digs[i] = DIGITS[BASE - 1];
      } else {
        digs[i] = DIGITS[d];
        borrow = false;
      }
    }
    if (borrow) {
      if (head === 'a') return 'Z' + DIGITS[BASE - 1];
      if (head === 'A') return null;
      const h = String.fromCharCode(head.charCodeAt(0) - 1);
      if (h < 'Z') {
        digs.push(DIGITS[BASE - 1]);
      } else {
        digs.pop();
      }
      return h + digs.join('');
    }
    return head + digs.join('');
  }

  function generateKeyBetween(a, b) {
    if (a != null) validateOrderKey(a);
    if (b != null) validateOrderKey(b);
    if (a != null && b != null && a >= b) {
      // Fallback defensivo si dos claves coincidieran por importación externa
      return a + DIGITS[Math.floor(BASE / 2)];
    }
    if (a == null) {
      if (b == null) return INTEGER_ZERO;
      const ib = getIntegerPart(b);
      const fb = b.slice(ib.length);
      if (ib === SMALLEST_INTEGER) {
        return ib + midpoint('', fb);
      }
      if (ib < b) {
        return ib;
      }
      const res = decrementInteger(ib);
      if (res == null) {
        throw new Error('No se puede decrementar por debajo del mínimo');
      }
      return res;
    }
    if (b == null) {
      const ia = getIntegerPart(a);
      const fa = a.slice(ia.length);
      const i = incrementInteger(ia);
      return i == null ? ia + midpoint(fa, null) : i;
    }
    const ia = getIntegerPart(a);
    const fa = a.slice(ia.length);
    const ib = getIntegerPart(b);
    const fb = b.slice(ib.length);
    if (ia === ib) {
      return ia + midpoint(fa, fb);
    }
    const i = incrementInteger(ia);
    if (i == null) {
      throw new Error('No se puede incrementar el entero');
    }
    if (i < b) return i;
    return ia + midpoint(fa, null);
  }

  function generateNKeysBetween(a, b, n) {
    if (n === 0) return [];
    if (n === 1) return [generateKeyBetween(a, b)];
    if (b == null) {
      let c = generateKeyBetween(a, b);
      const result = [c];
      for (let i = 1; i < n; i++) {
        c = generateKeyBetween(c, b);
        result.push(c);
      }
      return result;
    }
    if (a == null) {
      let c = generateKeyBetween(a, b);
      const result = [c];
      for (let i = 1; i < n; i++) {
        c = generateKeyBetween(a, c);
        result.push(c);
      }
      result.reverse();
      return result;
    }
    const mid = Math.floor(n / 2);
    const c = generateKeyBetween(a, b);
    return [
      ...generateNKeysBetween(a, c, mid),
      c,
      ...generateNKeysBetween(c, b, n - mid - 1)
    ];
  }

  function compareKeys(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.FractionalIndex = {
    generateKeyBetween,
    generateNKeysBetween,
    compareKeys,
    INTEGER_ZERO
  };
})(window);
