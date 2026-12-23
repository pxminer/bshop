import { busyOn } from '../_slots.js';

// GET /api/slots?date=РРРР-ММ-ДД → { busy: { 'Маріанна': [[600, 660]], 'Катерина': [] } }
export async function onRequestGet({ request, env }) {
  const date = new URL(request.url).searchParams.get('date') ?? '';
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return new Response('bad', { status: 400 });
  try {
    return Response.json({ busy: await busyOn(env, date) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response('failed', { status: 502 });
  }
}
