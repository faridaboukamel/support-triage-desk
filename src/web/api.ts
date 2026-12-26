import { useCallback, useEffect, useState } from 'react'

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('Cannot reach the server. Check that it is running.')
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'The request failed.')
  return data as T
}

/** Loads data when the path changes, and again whenever reload() is called. */
export function useApi<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true // ignore a slow answer that arrives after the path has changed
    api<T>(path).then(
      (data) => current && setState({ path, data }),
      (error: Error) => current && setState({ path, error: error.message }),
    )
    return () => void (current = false)
  }, [path, version])

  const reload = useCallback(() => setVersion((n) => n + 1), [])
  return { data: state.data, error: state.error, stale: state.path !== path, reload }
}

export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const update = () => setRoute(read())
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  return route
}
