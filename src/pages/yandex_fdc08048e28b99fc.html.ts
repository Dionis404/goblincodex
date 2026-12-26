import type { APIRoute } from 'astro';

export const prerender = false;

// Keep the exact ownership-verification document intact. Cloudflare's
// automatic HTML JavaScript Detections injection would otherwise alter it.
export const GET: APIRoute = () => new Response(
  '<html>\n    <head>\n        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">\n    </head>\n    <body>Verification: fdc08048e28b99fc</body>\n</html>\n',
  { headers: {
    'Content-Type': 'text/html; charset=UTF-8',
    'Cache-Control': 'no-store, no-transform',
  } },
);
