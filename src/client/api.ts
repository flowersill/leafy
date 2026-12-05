/** Fetch JSON and surface server errors consistently, including empty error responses. */
export async function requestJson<T = unknown>(
  url: string,
  options?: RequestInit,
  fallback?: string,
): Promise<T> {
  const response = await fetch(url, options)
  const data: unknown = await response.json().catch(error => {
    if (response.ok) throw error
    return {}
  })
  if (!response.ok) {
    const error = data && typeof data === 'object' && 'error' in data ? data.error : undefined
    throw new Error(typeof error === 'string' && error ? error : fallback || response.statusText || `HTTP ${response.status}`)
  }
  return data as T
}

export function postJson<T = unknown>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}
