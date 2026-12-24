import { serve } from './static.mjs';
const { port } = await serve(Number(process.env.PORT ?? 4173));
console.log(`http://localhost:${port}`);
