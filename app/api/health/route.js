export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({
    ok: true,
    service: 'vless-ws-clean',
    region: process.env.VERCEL_REGION || 'unknown',
    hasUuid: Boolean(process.env.VLESS_UUID),
    time: new Date().toISOString(),
  });
}
