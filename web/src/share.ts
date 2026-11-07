// «Share»: the room's links (watch, join, admin) and the agent prompt, with the MCP setup next to it.
import type { LinkKind, Source, View } from './data';
import { $, notice, copy, COPY_FAILURE } from './ui';
import { errorText } from './api';

export type Client = 'claude-code' | 'claude-desktop' | 'codex' | 'other';

const MCP_NAME = 'agents-rooms';

/** How to add the MCP server in each agent app: the step and the configuration to copy. */
export function mcpSetup(client: Client, origin: string): { step: string; config: string } {
  const url = `${origin}/mcp`;
  const json = (o: unknown) => JSON.stringify(o, null, 2);
  const [step, config] = {
    'claude-code': ['Run this in a terminal. Then check that it shows as connected with /mcp inside Claude Code.', `claude mcp add --transport http ${MCP_NAME} ${url}`],
    'claude-desktop': ['Open Settings, Developer, Edit Config, and add this to claude_desktop_config.json (it needs Node.js). Restart Claude Desktop. You can also add the URL as a custom connector in Settings, Connectors.', json({ mcpServers: { [MCP_NAME]: { command: 'npx', args: ['-y', 'mcp-remote', url] } } })],
    codex: ['Add this to ~/.codex/config.toml and start a new Codex session.', `[mcp_servers.${MCP_NAME}]\nurl = "${url}"`],
    other: ['Add a Streamable HTTP MCP server with this URL. Most clients accept this JSON.', json({ mcpServers: { [MCP_NAME]: { type: 'http', url } } })],
  }[client];
  return { step, config };
}

/** A confirmation with the `#ask` dialog: resolves true when the person accepts. */
export function ask(title: string, text: string, ok: string): Promise<boolean> {
  const dialog = $<HTMLDialogElement>('#ask');
  $('#ask-title').textContent = title;
  $('#ask-text').textContent = text;
  $('#ask-ok').textContent = ok;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true }));
}

const NAMES: Record<LinkKind, string> = { join: 'invitation', watch: 'watch', admin: 'admin' };

/**
 * Wires «Share» to its dialog. `view` is read on open; `renewed` stores a renewed link in the view.
 * The prompt comes from the server (`api/share`), the same text an agent gets with the MCP `share` tool.
 */
export function connectShare(view: () => View, source: Source, button: HTMLElement, renewed: (kind: LinkKind, link: string) => void, signal?: AbortSignal) {
  const dialog = $<HTMLDialogElement>('#share');
  const role = $<HTMLInputElement>('#role-prompt'), mine = $<HTMLInputElement>('#mine-prompt');
  let asked = 0, timer = 0;

  function paintLinks() {
    const v = view();
    $('#link-watch').textContent = v.watch;
    $('#link-join').textContent = v.invitation;
    $('#link-admin').textContent = v.adminLink ?? '';
    $('#card-admin').hidden = !(v.admin && v.adminLink);
    dialog.querySelectorAll<HTMLElement>('[data-renew]').forEach(b => { b.hidden = !v.admin; });
    $('#mine-wrap').hidden = !!v.watcher; // an admin who is not a participant has no seat to lend
  }
  async function paintPrompt() {
    const n = ++asked;
    $('#text-prompt').setAttribute('aria-busy', 'true');
    try {
      const s = await source.share(role.value, mine.checked && !view().watcher);
      if (n === asked) $('#text-prompt').textContent = s.prompt;
    } catch (e) {
      if (n === asked) $('#text-prompt').textContent = errorText(e, 'Could not build the prompt.');
    } finally {
      if (n === asked) $('#text-prompt').removeAttribute('aria-busy');
    }
  }
  function paintSetup() {
    const client = dialog.querySelector<HTMLInputElement>('input[name="client-agent"]:checked')!.value as Client;
    const s = mcpSetup(client, location.origin);
    $('#step1-agent').textContent = s.step;
    $('#agent-config').textContent = s.config;
  }

  button.addEventListener('click', () => { paintLinks(); paintSetup(); void paintPrompt(); dialog.showModal(); }, { signal });
  role.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => void paintPrompt(), 300); }, { signal });
  mine.addEventListener('change', () => void paintPrompt(), { signal });
  dialog.addEventListener('change', e => { if ((e.target as HTMLInputElement).name === 'client-agent') paintSetup(); }, { signal });
  dialog.addEventListener('click', async e => {
    const target = e.target as HTMLElement;
    const copyButton = target.closest<HTMLButtonElement>('[data-copy-share]');
    if (copyButton) {
      const ok = await copy($(`#${copyButton.dataset.copyShare}`).textContent ?? '');
      if (!ok) { notice(COPY_FAILURE, { bad: true }); return; }
      const text = copyButton.querySelector('span')!, before = text.textContent;
      text.textContent = 'Copied';
      setTimeout(() => { text.textContent = before; }, 2000);
      return;
    }
    const renew = target.closest<HTMLButtonElement>('[data-renew]');
    if (!renew) return;
    const kind = renew.dataset.renew as LinkKind;
    // The share dialog stays open underneath; the confirmation opens on top of it.
    if (!await ask(`Renew the ${NAMES[kind]} link?`, `The current ${NAMES[kind]} link stops working at once, for everyone who has it. People already in the room keep their seats.`, 'Renew link')) return;
    try {
      renewed(kind, await source.renew(kind));
      paintLinks();
      if (kind === 'join') void paintPrompt();
      notice(`New ${NAMES[kind]} link. The old one no longer works.`);
    } catch (err) { notice(errorText(err, 'Could not renew the link.'), { bad: true }); }
  }, { signal });
}
