// GET /catalog — 준비된 강의 목록. 위젯이 "준비중" 표시를 판단하는 데 사용.
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { getReadyLectures } from '../lib/supabase';

export async function catalog(c: Context<{ Bindings: Env }>) {
  const ready = await getReadyLectures(c.env);
  return c.json({ ready });
}
