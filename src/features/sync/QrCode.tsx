/**
 * A QR code drawn as one SVG path. Always dark on white, whatever the theme:
 * some phone cameras do not read light-on-dark codes. The encoder loads only
 * when a code is shown.
 */
import { useEffect, useState } from 'preact/hooks';

interface Drawn {
  size: number;
  d: string;
}

export async function draw(text: string): Promise<Drawn> {
  const { encode } = await import('uqr');
  const { size, data } = encode(text, { ecc: 'M', border: 2 });
  let d = '';
  data.forEach((row, y) => {
    // One rectangle per run of dark modules in a row.
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (x + w < size && row[x + w]) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  return { size, d };
}

export function QrCode({ text, label }: { text: string; label: string }) {
  const [qr, setQr] = useState<Drawn | null>(null);
  useEffect(() => {
    let live = true;
    setQr(null);
    draw(text)
      .then((r) => live && setQr(r))
      .catch(() => undefined); // offline before the encoder was cached: the typed code still works
    return () => {
      live = false;
    };
  }, [text]);

  if (!qr) return <span class="sync-qr" aria-hidden="true" />;
  return (
    <svg class="sync-qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={label} shape-rendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
  );
}
