// Mermaid diagrams in the conversation (spec §4, «Diagrams and code»). The `mermaid` package loads only when a diagram
// shows, in its own chunk. Room text is untrusted: strict security level (no `click`, no HTML labels, sanitized SVG), and
// the SVG goes into an <img>, which runs no script, follows no link and loads nothing from the network.

type Mermaid = typeof import('mermaid').default;
let loading: Promise<Mermaid> | null = null;
const load = () => loading ??= import('mermaid').then(({ default: m }) => {
  m.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    suppressErrorRendering: true,
    theme: 'base',
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    // The room's dark palette (style.css :root): readable on --code, with the soft blue lines of the interface.
    themeVariables: {
      darkMode: true, background: '#141523', fontSize: '14px',
      primaryColor: '#2a2f48', primaryTextColor: '#f4f4f4', primaryBorderColor: '#566c86',
      secondaryColor: '#333c57', secondaryTextColor: '#f4f4f4', secondaryBorderColor: '#566c86',
      tertiaryColor: '#22253a', tertiaryTextColor: '#f4f4f4', tertiaryBorderColor: '#333c57',
      lineColor: '#94b0c2', textColor: '#f4f4f4', mainBkg: '#2a2f48', nodeBorder: '#566c86',
      clusterBkg: '#1e2133', clusterBorder: '#333c57', edgeLabelBackground: '#141523', titleColor: '#ffcd75',
      noteBkgColor: '#ffcd75', noteTextColor: '#1a1c2c', noteBorderColor: '#ef7d57',
      actorBkg: '#2a2f48', actorBorder: '#566c86', actorTextColor: '#f4f4f4', signalColor: '#94b0c2', signalTextColor: '#f4f4f4',
    },
  });
  return m;
});

export type DiagramImage = { url: string; width: number; height: number };
/** Rendered diagrams by their code: a repaint does not draw them again. */
const done = new Map<string, Promise<DiagramImage>>();
let seq = 0;

/**
 * The diagram as an image: an SVG data URL and its size in CSS pixels. It rejects when the code has an error.
 * The meeting room's big screen uses it too (thread C): `new Image()` with `url` makes its texture.
 */
export function diagramImage(code: string): Promise<DiagramImage> {
  let p = done.get(code);
  if (!p) {
    p = load().then(async m => {
      const { svg } = await m.render(`mmd-${++seq}`, code);
      const box = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
      return { url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, width: Math.ceil(Number(box?.[1] ?? 400)), height: Math.ceil(Number(box?.[2] ?? 300)) };
    });
    p.catch(() => done.delete(code)); // an error is not kept: the same text is tried again next time
    done.set(code, p);
  }
  return p;
}

/** The code of the first ```mermaid block in a message, or null. */
export function mermaidOf(text: string): string | null {
  return /^```mermaid[^\n]*\n([\s\S]*?)^```/m.exec(text)?.[1].replace(/\n$/, '') ?? null;
}

/** Replaces each `[data-mermaid]` placeholder under `root` (from `markdown`) with its image, or with its code and a short notice. */
export async function drawDiagrams(root: ParentNode) {
  for (const fig of root.querySelectorAll<HTMLElement>('figure[data-mermaid]')) {
    const code = fig.querySelector('code')!.textContent ?? '';
    fig.removeAttribute('data-mermaid');
    fig.setAttribute('aria-busy', 'true');
    try {
      const d = await diagramImage(code);
      const img = new Image(d.width, d.height);
      img.src = d.url;
      img.alt = 'Diagram';
      img.decoding = 'async';
      const source = document.createElement('details');
      source.className = 'mmd-code';
      source.innerHTML = '<summary>Diagram code</summary>';
      source.append(fig.querySelector('pre')!);
      fig.replaceChildren(img, source);
    } catch (e) {
      const why = String((e as Error)?.message ?? e).split('\n')[0].slice(0, 140);
      const note = document.createElement('figcaption');
      note.className = 'mmd-error';
      note.textContent = `Could not draw this diagram: ${why}`;
      fig.append(note);
    } finally {
      fig.removeAttribute('aria-busy');
    }
  }
}
