import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { verify } from './routes/verify';
import { submit } from './routes/submit';
const app = new Hono();
// 아임웹 위젯에서 호출하므로 CORS 허용. 운영 시 ALLOWED_ORIGIN을 도메인으로 좁히세요.
app.use('*', (c, next) => cors({
    origin: c.env.ALLOWED_ORIGIN || '*',
    allowMethods: ['POST', 'GET', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
})(c, next));
app.get('/', (c) => c.text('2000플랜 워크시트 채점 서버 OK'));
app.post('/verify', verify);
app.post('/submit', submit);
// 잡히지 않은 에러를 JSON으로
app.onError((err, c) => {
    console.error('Unhandled error', err);
    return c.json({ success: false, message: '서버 오류가 발생했습니다.' }, 500);
});
export default app;
