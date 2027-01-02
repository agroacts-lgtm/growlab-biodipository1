const GAS_URL =
  'https://script.google.com/macros/s/AKfycbzcN5kpjjBFxaP_DoWtOsGKeUTJ1fWO5Hm5kMusd68Xh7ubBJVMtAPdsjW8HcXAiRT3/exec';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const params = new URLSearchParams(req.query || {});
  if (!params.get('action')) params.set('action', 'search');

  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(Number(req.query?.timeoutMs) || 22000, 5000), 32000);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(`${GAS_URL}?${params.toString()}`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal
    });

    const rawText = await upstream.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        status: 'error',
        message: rawText.includes('<!DOCTYPE html>')
          ? 'Apps Script returned HTML (check deployment access or re-deploy)'
          : 'Invalid JSON from Apps Script',
        results: []
      });
    }

    return res.status(200).json(parsed);
  } catch (err) {
    const isTimeout = err && err.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      status: 'error',
      message: isTimeout
        ? `Search timed out after ${Math.round(timeoutMs / 1000)}s. Run syncIndex() in Apps Script to pre-build the index.`
        : (err?.message || 'Upstream fetch failed'),
      results: []
    });
  } finally {
    clearTimeout(timer);
  }
}
