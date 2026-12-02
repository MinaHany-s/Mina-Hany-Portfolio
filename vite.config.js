import { defineConfig, loadEnv } from 'vite';
import chatFunction from './api/chat.js';
import { MAX_REQUEST_BYTES } from './api/chat.js';

function localChatApi() {
  return {
    name: 'ask-mina-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (new URL(request.url || '/', 'http://localhost').pathname !== '/api/chat') {
          next();
          return;
        }

        const contentLength = Number(request.headers['content-length']);
        if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
          request.resume();
          response.statusCode = 413;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify({ error: 'Request is too large.' }));
          return;
        }

        const chunks = [];
        let bytesRead = 0;
        let oversized = false;
        request.on('data', (chunk) => {
          bytesRead += chunk.length;
          if (bytesRead > MAX_REQUEST_BYTES) {
            oversized = true;
            chunks.length = 0;
            return;
          }
          if (!oversized) chunks.push(chunk);
        });

        request.on('end', async () => {
          if (oversized) {
            response.statusCode = 413;
            response.setHeader('Content-Type', 'application/json; charset=utf-8');
            response.end(JSON.stringify({ error: 'Request is too large.' }));
            return;
          }

          try {
            const headers = new Headers();
            for (const name of [
              'content-type',
              'content-length',
              'host',
              'origin',
              'x-forwarded-proto',
              'x-forwarded-for',
              'x-real-ip',
              'x-vercel-forwarded-for',
            ]) {
              const value = request.headers[name];
              if (value) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
            }

            const method = request.method || 'GET';
            const rawBody = Buffer.concat(chunks).toString('utf8');
            const webRequest = new Request(
              new URL(request.url || '/api/chat', `http://${request.headers.host || 'localhost'}`),
              {
                method,
                headers,
                ...(method === 'GET' || method === 'HEAD' || !rawBody ? {} : { body: rawBody }),
              },
            );
            const webResponse = await chatFunction.fetch(webRequest);
            response.statusCode = webResponse.status;
            webResponse.headers.forEach((value, name) => response.setHeader(name, value));
            response.end(await webResponse.text());
          } catch (error) {
            next(error);
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const serverEnv = {
    ...loadEnv(mode, process.cwd(), 'OPENAI_'),
    ...loadEnv(mode, process.cwd(), 'UPSTASH_'),
  };
  for (const key of ['OPENAI_API_KEY', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) {
    if (!process.env[key] && serverEnv[key]) process.env[key] = serverEnv[key];
  }

  return {
    plugins: [localChatApi()],
  };
});
