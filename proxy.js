const http = require('node:http');
const { URL } = require('node:url');

const PORT = process.env.PORT || 10000;
const SUPABASE_ORIGIN = 'https://tlwediaktrkjrplrooui.supabase.co';
const ALLOWED_ORIGIN = 'https://vibestyle52.github.io';

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && origin !== ALLOWED_ORIGIN) {
    res.writeHead(403, {'content-type':'text/plain; charset=utf-8'});
    return res.end('Origin not allowed');
  }
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD');
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'apikey,authorization,content-type,prefer,range,x-client-info,x-upsert,x-supabase-api-version');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Access-Control-Expose-Headers', 'content-range,range,etag');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const incoming = new URL(req.url, 'http://localhost');
  if (incoming.pathname === '/health') {
    res.writeHead(200, {'content-type':'application/json'});
    return res.end(JSON.stringify({ok:true,service:'vibestyle-api'}));
  }

  let target;
  if (incoming.pathname.startsWith('/supabase/')) {
    target = new URL(incoming.pathname.slice('/supabase'.length) + incoming.search, SUPABASE_ORIGIN);
  } else if (incoming.pathname === '/sdk') {
    target = new URL('/npm/@supabase/supabase-js@2/dist/umd/supabase.js', 'https://cdn.jsdelivr.net');
  } else if (incoming.pathname === '/image') {
    const raw = incoming.searchParams.get('url');
    if (!raw) { res.writeHead(400); return res.end('Missing url'); }
    try {
      const imageUrl = new URL(raw);
      if (imageUrl.protocol !== 'https:' || imageUrl.hostname !== 'images.unsplash.com') throw new Error('host');
      target = imageUrl;
    } catch {
      res.writeHead(400, {'content-type':'text/plain'});
      return res.end('Image host not allowed');
    }
  } else {
    res.writeHead(404, {'content-type':'text/plain'});
    return res.end('Not found');
  }

  try {
    const headers = {};
    for (const key of ['accept','apikey','authorization','content-type','prefer','range','x-client-info','x-upsert']) {
      if (req.headers[key]) headers[key] = req.headers[key];
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: ['GET','HEAD'].includes(req.method) ? undefined : body,
      redirect: 'follow'
    });
    const outHeaders = {};
    for (const key of ['content-type','cache-control','content-range','accept-ranges','etag','last-modified']) {
      const value = upstream.headers.get(key);
      if (value) outHeaders[key] = value;
    }
    res.writeHead(upstream.status, outHeaders);
    if (req.method === 'HEAD' || !upstream.body) return res.end();
    const data = Buffer.from(await upstream.arrayBuffer());
    res.end(data);
  } catch (error) {
    res.writeHead(502, {'content-type':'application/json'});
    res.end(JSON.stringify({error:'upstream_unavailable'}));
  }
});

server.listen(PORT, '0.0.0.0', () => console.log('VIBESTYLE API proxy listening on ' + PORT));
