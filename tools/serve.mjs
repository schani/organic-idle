import { serve } from './static.mjs';

const first = Number(process.env.PORT ?? 4173);
for (let port = first; ; port++) {
  try { await serve(port); console.log(`http://localhost:${port}`); break; } catch (e) { if (e.code !== 'EADDRINUSE' || port > first + 20) throw e; }
}
