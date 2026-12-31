// The server keeps a folder from your PC in memory for a while. If it has dropped it, send it again.
let resend: (() => Promise<void>) | null = null;
export const onFolderGone = (handler: typeof resend) => { resend = handler; };

export async function aiFetch(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<Response> {
  const send = () => fetch(`/api/ai${path}`, body ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { method });
  const res = await send();
  if (res.status !== 410 || !resend) return res;
  await resend();
  return send();
}

export async function errorFrom(res: Response) {
  return (await res.json().catch(() => null))?.error ?? 'The server is not responding.';
}
