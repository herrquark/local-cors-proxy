import { afterEach, describe, expect, it } from 'vitest';
import { startProxy } from '../src/lib/index.js';
import http from 'http';
import type { Server } from 'http';

// Create a tiny upstream server to act as the target of the proxy
function createUpstream(handler: (req: http.IncomingMessage, res: http.ServerResponse) => void) {
    const upstream = http.createServer(handler);
    return new Promise<Server>((resolve) => {
        upstream.listen(0, () => resolve(upstream));
    });
}

function getAddressPort(server: Server): number {
    const addr = server.address();
    if (addr && typeof addr === 'object') return addr.port;
    throw new Error('Server has no address');
}

describe('local-cors-proxy', () => {
    let upstream: Server;
    let proxy: Server;

    afterEach(async () => {
        if (proxy) await new Promise<void>((r) => proxy.close(() => r()));
        if (upstream) await new Promise<void>((r) => upstream.close(() => r()));
    });

    it('forwards requests under the partial and sets cache headers', async () => {
        upstream = await createUpstream((req, res) => {
            res.setHeader('access-control-allow-origin', '*');
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end('ok');
        });
        const upstreamPort = getAddressPort(upstream);
        const upstreamUrl = `http://127.0.0.1:${upstreamPort}`;

        // Start proxy on ephemeral port 0
        proxy = startProxy(0, upstreamUrl, '/proxy', true, '*');
        const proxyPort = getAddressPort(proxy);

        const body = await fetch(`http://127.0.0.1:${proxyPort}/proxy/hello`).then((r) => {
            expect(r.status).toBe(200);
            expect(r.headers.get('cache-control')).toContain('public');
            expect(r.headers.get('expires')).toBeTruthy();
            return r.text();
        });
        expect(body).toBe('ok');
    });

    it('sets custom cache headers when maxAge is provided', async () => {
        upstream = await createUpstream((req, res) => {
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end('ok');
        });
        const upstreamPort = getAddressPort(upstream);
        const upstreamUrl = `http://127.0.0.1:${upstreamPort}`;

        const customMaxAge = 120; // 2 minutes
        proxy = startProxy(0, upstreamUrl, '/proxy', true, '*', customMaxAge);
        const proxyPort = getAddressPort(proxy);

        const r = await fetch(`http://127.0.0.1:${proxyPort}/proxy/hello`);
        expect(r.status).toBe(200);
        expect(r.headers.get('cache-control')).toBe(`public, max-age=${customMaxAge}`);
        expect(r.headers.get('expires')).toBeTruthy();
    });

    it('omits cache headers when maxAge is 0', async () => {
        upstream = await createUpstream((req, res) => {
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end('ok');
        });
        const upstreamPort = getAddressPort(upstream);
        const upstreamUrl = `http://127.0.0.1:${upstreamPort}`;

        proxy = startProxy(0, upstreamUrl, '/proxy', true, '*', 0);
        const proxyPort = getAddressPort(proxy);

        const r = await fetch(`http://127.0.0.1:${proxyPort}/proxy/hello`);
        expect(r.status).toBe(200);
        expect(r.headers.get('cache-control')).toBeNull();
        expect(r.headers.get('expires')).toBeNull();
    });

    it('overrides upstream access-control-allow-origin to *', async () => {
        upstream = await createUpstream((req, res) => {
            res.setHeader('access-control-allow-origin', 'http://wrong.origin');
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end('ok');
        });
        const upstreamPort = getAddressPort(upstream);
        const upstreamUrl = `http://127.0.0.1:${upstreamPort}`;

        const desiredOrigin = '*';
        proxy = startProxy(0, upstreamUrl, '/proxy', true, desiredOrigin);
        const proxyPort = getAddressPort(proxy);

        const resp = await fetch(`http://127.0.0.1:${proxyPort}/proxy/hello`);
        expect(resp.status).toBe(200);
        expect(resp.headers.get('access-control-allow-origin')).toBe('*');
        const text = await resp.text();
        expect(text).toBe('ok');
    });

    it('adds access-control-allow-origin as * when upstream is missing it', async () => {
        upstream = await createUpstream((req, res) => {
            // No A-C-A-O header from upstream
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end('ok');
        });
        const upstreamPort = getAddressPort(upstream);
        const upstreamUrl = `http://127.0.0.1:${upstreamPort}`;

        const desiredOrigin = '*';
        proxy = startProxy(0, upstreamUrl, '/proxy', true, desiredOrigin);
        const proxyPort = getAddressPort(proxy);

        const resp = await fetch(`http://127.0.0.1:${proxyPort}/proxy/hello`);
        expect(resp.status).toBe(200);
        expect(resp.headers.get('access-control-allow-origin')).toBe('*');
        const text = await resp.text();
        expect(text).toBe('ok');
    });
});
