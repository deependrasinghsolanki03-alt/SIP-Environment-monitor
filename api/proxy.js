const DEFAULT_WORKER_URL =
  'https://smart-environment-api.deependrasinghsolanki03.workers.dev';

async function readRawBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return req.body.length > 0 ? req.body : undefined;
    }
    if (typeof req.body === 'object' && Object.keys(req.body).length === 0) {
      return undefined;
    }
    return JSON.stringify(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : undefined;
}

export default async function handler(req, res) {
  const workerBase = (
    process.env.CLOUDFLARE_WORKER_URL || DEFAULT_WORKER_URL
  )
    .trim()
    .replace(/\/+$/, '');
  const deviceToken = (process.env.DEVICE_TOKEN || '').trim();

  if (!deviceToken) {
    res.status(500).json({
      success: false,
      error:
        'Server configuration error: Set DEVICE_TOKEN in Vercel Environment Variables.',
    });
    return;
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const rawPathParam = req.query?.path ?? reqUrl.searchParams.get('path') ?? '';
  const pathFromQuery = Array.isArray(rawPathParam)
    ? rawPathParam.join('/')
    : String(rawPathParam);
  const pathFromUrl = reqUrl.pathname.startsWith('/api/v1/')
    ? reqUrl.pathname.slice('/api/v1/'.length)
    : '';
  const cleanSubPath = (pathFromQuery || pathFromUrl).replace(/^\/+/, '');

  if (
    !cleanSubPath ||
    cleanSubPath.includes('..') ||
    cleanSubPath.includes('://')
  ) {
    res.status(400).json({ success: false, error: 'Invalid API proxy path' });
    return;
  }

  const forwardParams = new URLSearchParams(reqUrl.searchParams);
  forwardParams.delete('path');
  const qs = forwardParams.toString();
  const targetUrl = `${workerBase}/api/dashboard/${cleanSubPath}${qs ? `?${qs}` : ''}`;

  try {
    const method = (req.method || 'GET').toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody ? await readRawBody(req) : undefined;

    const upstreamResp = await fetch(targetUrl, {
      method,
      headers: {
        Authorization: `Bearer ${deviceToken}`,
        Accept: req.headers?.accept || 'application/json',
        ...(hasBody && body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    });

    const contentType =
      upstreamResp.headers.get('content-type') || 'application/json; charset=utf-8';
    const contentDisposition = upstreamResp.headers.get('content-disposition');

    res.status(upstreamResp.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    if (contentDisposition) {
      res.setHeader('Content-Disposition', contentDisposition);
    }

    const text = await upstreamResp.text();
    res.send(text);
  } catch (err) {
    res.status(502).json({
      success: false,
      error:
        err instanceof Error
          ? `Cloudflare Worker unreachable: ${err.message}`
          : 'Cloudflare Worker proxy request failed',
    });
  }
}
