/**
 * Simple WebVTT parser.
 * Returns sorted array of cues: { start_ms, end_ms, text }.
 */
export type VttCue = { start: number; end: number; text: string };

function parseTime(s: string): number {
  // "HH:MM:SS.mmm" or "MM:SS.mmm"
  const parts = s.trim().split(':');
  let h = 0,
    m = 0,
    rest = '0';
  if (parts.length === 3) {
    [h, m, rest] = [parseInt(parts[0], 10) || 0, parseInt(parts[1], 10) || 0, parts[2]];
  } else if (parts.length === 2) {
    [m, rest] = [parseInt(parts[0], 10) || 0, parts[1]];
  } else {
    rest = parts[0];
  }
  const [secStr, msStr] = rest.split('.');
  const sec = parseInt(secStr || '0', 10) || 0;
  const ms = parseInt((msStr || '0').padEnd(3, '0').slice(0, 3), 10) || 0;
  return (h * 3600 + m * 60 + sec) * 1000 + ms;
}

export function parseVtt(body: string): VttCue[] {
  if (!body) return [];
  const lines = body.replace(/\r/g, '').split('\n');
  const cues: VttCue[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.includes('-->')) {
      const [l, r] = line.split('-->').map((x) => x.trim().split(' ')[0]);
      const start = parseTime(l);
      const end = parseTime(r);
      const textLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        textLines.push(lines[i]);
        i++;
      }
      cues.push({
        start,
        end,
        text: textLines.join('\n').replace(/<[^>]+>/g, ''),
      });
    }
    i++;
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export async function loadVttCues(url: string): Promise<VttCue[]> {
  try {
    const r = await fetch(url);
    if (!r.ok) return [];
    const body = await r.text();
    return parseVtt(body);
  } catch {
    return [];
  }
}

export function cueAtTime(cues: VttCue[], time_ms: number): string {
  if (!cues.length) return '';
  // Linear search is fine for typical subtitle counts (<1000).
  for (const c of cues) {
    if (time_ms >= c.start && time_ms <= c.end) return c.text;
    if (c.start > time_ms) break;
  }
  return '';
}
