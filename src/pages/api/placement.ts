import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ request }) => {
  const hdr =
    request.headers.get('cf-placement') ??
    request.headers.get('CF-Placement') ??
    '';

  const cf =
    (
      request as Request & {
        cf?: { colo?: string; country?: string; city?: string };
      }
    ).cf ?? {};

  const colo = cf.colo ?? null;
  const country = cf.country ?? null;
  const city = cf.city ?? null;
  const ray = request.headers.get('cf-ray') ?? null;
  const isLocalDev = import.meta.env.DEV || (!hdr && !ray);

  return Response.json(
    {
      placement: isLocalDev ? 'dev' : hdr || colo || 'unknown',
      colo,
      country,
      city,
      httpHeader: hdr || null,
      ray,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
};
