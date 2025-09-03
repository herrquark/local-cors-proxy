import express from 'express';
import cors from 'cors';
import chalk from 'chalk';
import { createProxyMiddleware } from 'http-proxy-middleware';

const { green, blue, red, bgGreen, cyan, bold } = chalk;

// seconds from now -> IMF-fixdate (GMT) string
function expiresIn(seconds: number): string {
    return new Date(Date.now() + seconds * 1000).toUTCString();
}

export function startProxy(
    port: number,
    proxyUrl: string,
    proxyPartial: string,
    credentials: boolean,
    origin: string,
    maxAge: number = 60 * 60 * 24 * 30
) {
    const app = express();

    app.use(cors({ credentials, origin }));

    // Express 5 uses path-to-regexp v8; use a RegExp catch-all for preflight
    app.options(/.*/, cors({ credentials, origin }));

    // remove trailing slash
    const cleanProxyUrl = proxyUrl.replace(/\/$/, '');

    // remove all slashes at the beginning
    const cleanProxyPartial = proxyPartial.replace(/^\/+/g, '/');

    const proxyMw = createProxyMiddleware({
        target: cleanProxyUrl,
        changeOrigin: true,
        on: {
            proxyReq: (proxyReq, req) => {
                console.log(green('Request Proxied -> ' + req.url));
            },
            proxyRes: (proxyRes) => {
                // Force configured ACAO
                proxyRes.headers['access-control-allow-origin'] = origin;

                // Set/override cache headers if enabled
                if (maxAge > 0) {
                    const exp = expiresIn(maxAge);
                    proxyRes.headers['expires'] = exp;
                    proxyRes.headers['cache-control'] = `public, max-age=${maxAge}`;
                }
            },
        },
    });

    app.use(cleanProxyPartial || '/', proxyMw);

    const server = app.listen(port);

    server.on('error', function (err: any) {
        console.error(red(`Proxy Error: ${err.message}`));
    });
    server.on('clientError', function (err: any) {
        console.error(red(`Client Error: ${err.message}`));
    });

    const address = server.address();
    const effectivePort = typeof address === 'object' && address ? address.port : port;

    // Welcome Message
    console.log(bgGreen.black.bold.underline('\n Proxy Active \n'));
    console.log(blue(`Proxy Url: ${green(cleanProxyUrl)}`));
    console.log(blue(`Proxy Partial: ${green(cleanProxyPartial)}`));
    console.log(blue(`Port: ${green(String(effectivePort))}`));
    console.log(blue(`Credentials: ${green(String(credentials))}`));
    console.log(blue(`Origin: ${green(origin)}\n`));
    console.log(blue(`Force Expiry: ${green(String(maxAge))}\n`));
    console.log(cyan(`To start using the proxy simply replace the proxied part of your url with: ${bold(`http://localhost:${effectivePort}${cleanProxyPartial}\n`)}`));

    return server;
}
