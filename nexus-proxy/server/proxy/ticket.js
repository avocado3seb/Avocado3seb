// Proxy-Tickets: kurzlebige, signierte Berechtigungen, die Teil der Proxy-URL sind.
// So brauchen Seiten im sandboxed iframe (opaker Origin, ohne Cookies) keine Session.
import crypto from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function createTicketService(secret, ttlSeconds) {
  const key = crypto.createHash('sha256').update('nexus-ticket:' + secret).digest();

  function sign(payloadB64) {
    return b64u(crypto.createHmac('sha256', key).update(payloadB64).digest().subarray(0, 18));
  }

  return {
    /** @param {{uid:number, lang?:string}} claims */
    issue({ uid, lang = 'de' }, now = Date.now()) {
      const exp = Math.floor(now / 1000) + ttlSeconds;
      const payload = b64u(JSON.stringify({ u: uid, e: exp, l: lang === 'en' ? 'en' : 'de' }));
      return `${payload}.${sign(payload)}`;
    },
    /** @returns {{uid:number, exp:number, lang:string} | {error:'invalid'|'expired'}} */
    verify(ticket, now = Date.now()) {
      if (typeof ticket !== 'string') return { error: 'invalid' };
      const dot = ticket.indexOf('.');
      if (dot < 1) return { error: 'invalid' };
      const payload = ticket.slice(0, dot);
      const sig = ticket.slice(dot + 1);
      const expected = sign(payload);
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { error: 'invalid' };
      let data;
      try {
        data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      } catch {
        return { error: 'invalid' };
      }
      if (!Number.isInteger(data.u) || !Number.isInteger(data.e)) return { error: 'invalid' };
      if (data.e * 1000 < now) return { error: 'expired' };
      return { uid: data.u, exp: data.e, lang: data.l === 'en' ? 'en' : 'de' };
    },
  };
}
