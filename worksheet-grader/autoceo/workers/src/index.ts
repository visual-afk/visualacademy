import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './lib/types';
import { submitWorksheet } from './routes/submit';
import { profile } from './routes/profile';
import { processPendingBatch } from './lib/grade';

const app = new Hono<{ Bindings: Env }>();

// 아임웹 위젯에서 호출하므로 CORS 허용. 운영 시 ALLOWED_ORIGIN을 도메인으로 좁히세요.
app.use('*', (c, next) =>
  cors({
    origin: c.env.ALLOWED_ORIGIN || '*',
    allowMethods: ['POST', 'GET', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
  })(c, next),
);

app.get('/', (c) => c.text('오토사장반 워크시트 첨삭 서버 OK'));
app.post('/api/worksheet/:part/submit', submitWorksheet); // part0..part9 공용
app.post('/profile', profile);

// 잡히지 않은 에러를 JSON으로
app.onError((err, c) => {
  console.error('Unhandled error', err);
  return c.json({ success: false, message: '서버 오류가 발생했습니다.' }, 500);
});

// fetch = 위젯 API, scheduled = 1분마다 pending 제출 첨삭(cron)
export default {
  fetch: app.fetch,
  scheduled: async (_event: ScheduledController, env: Env, _ctx: ExecutionContext) => {
    await processPendingBatch(env);
  },
};
