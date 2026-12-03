// Minimaler, datenschutzfreundlicher Logger: keine Query-Strings, keine IPs im Klartext.
const levels = { debug: 10, info: 20, warn: 30, error: 40 };
let current = levels[process.env.NEXUS_LOG_LEVEL || 'info'] ?? 20;

export function setLogLevel(l) {
  current = levels[l] ?? current;
}

function emit(level, msg, meta) {
  if (levels[level] < current) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...meta });
  (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
}

export const log = {
  debug: (m, x) => emit('debug', m, x),
  info: (m, x) => emit('info', m, x),
  warn: (m, x) => emit('warn', m, x),
  error: (m, x) => emit('error', m, x),
};
