// 내 컴퓨터에서 돌릴 때 쓴다. 배포에서는 api/index.js가 같은 handler를 쓴다.
import http from 'node:http';
import { dataSource, handler } from './lib/app.js';

const port = Number(process.env.PORT ?? 4173);
http.createServer(handler).listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`http://localhost:${port}  자료: ${dataSource}`));
