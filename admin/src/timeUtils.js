export function getApiBase() {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) {
    return envUrl.endsWith('/api') ? envUrl : `${envUrl}/api`;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || 'localhost';
    return `http://${host}:5000/api`;
  }
  return 'http://localhost:5000/api';
}

export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const trimmed = String(timeStr).trim();
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    const h = Number(ampmMatch[1]);
    return `${h}:${ampmMatch[2]} ${ampmMatch[3].toUpperCase()}`;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match24) return trimmed;
  const h24 = Number(match24[1]);
  const mins = match24[2];
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${mins} ${period}`;
}
