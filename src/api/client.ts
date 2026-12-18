export class ApiClientError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}

export function buildApiUrl(path: string, baseUrl = ''): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  return `${cleanBase}${path}`;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { baseUrl?: string; timeoutMs?: number } = {},
): Promise<T> {
  const { baseUrl = '', timeoutMs = 5000, headers, ...fetchOpts } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildApiUrl(path, baseUrl), {
      ...fetchOpts,
      headers: {
        Accept: 'application/json',
        ...(fetchOpts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(headers || {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      throw new ApiClientError(
        `HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 140)}` : ''}`,
        response.status,
      );
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('Request timed out while contacting FastAPI backend.');
    }
    throw new ApiClientError(
      err instanceof Error ? err.message : 'Unable to reach FastAPI backend.',
    );
  } finally {
    clearTimeout(timer);
  }
}
