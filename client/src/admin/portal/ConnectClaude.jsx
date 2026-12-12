import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, cx } from '@/components/ui';
import { useConfirm, useToast } from '../providers';
import { timeAgo } from '../lib';

const PROMPT = 'Fill in my MAAC0 project from this code';

function CopyBox({ label, value, copyLabel = 'Copy', testId }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied');
    } catch {
      toast.info('Select the text and copy it with Ctrl+C (or ⌘+C on a Mac).');
    }
  };
  return (
    <div className="grid gap-1.5">
      {label && <span className="text-xs font-semibold text-muted">{label}</span>}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <textarea
          className="input min-h-0 flex-1 resize-none font-mono text-xs leading-relaxed break-all"
          rows={value.length > 90 ? 3 : 1}
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
          data-testid={testId}
        />
        <Button size="sm" variant="secondary" onClick={copy} className="shrink-0">
          {copyLabel}
        </Button>
      </div>
    </div>
  );
}

/**
 * "Connect with Claude": the product team makes a key for THIS product, pastes one command in a terminal in their
 * project folder, and their own Claude (Claude Code) fills in the form. The key is shown once.
 */
export default function ConnectClaude({ productId, productName, onReload }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, setData } = useApi(`/admin/portal/products/${productId}/claude`);
  const [fresh, setFresh] = useState(null); // { secret, command } right after making a key: shown once
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(false);

  const create = async () => {
    if (data?.on && !(await confirm({ title: 'Make a new key?', message: 'Your current key stops working straight away. You then run the new command once in your project folder.', confirmLabel: 'Make a new key' }))) return;
    setBusy('create');
    try {
      const res = await api.post(`/admin/portal/products/${productId}/claude`);
      setFresh({ secret: res.secret, command: res.command });
      setData({ on: true, key: res.key, mcpUrl: res.mcpUrl, command: res.command.replace(res.secret, '<your key>') });
      setOpen(true);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy('');
    }
  };
  const turnOff = async () => {
    if (!(await confirm({ title: 'Turn off the Claude connection?', message: `Claude can no longer change ${productName}. You can connect again at any time with a new key.`, confirmLabel: 'Turn off', danger: true }))) return;
    setBusy('off');
    try {
      setData(await api.del(`/admin/portal/products/${productId}/claude`));
      setFresh(null);
      toast.success('Claude is turned off for this product');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy('');
    }
  };

  const on = !!data?.on;
  return (
    <section className="card mb-6 p-5 sm:p-6" aria-labelledby="connect-claude" data-testid="connect-claude">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="connect-claude" className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            Connect with Claude
            <span className={cx('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', on ? 'bg-[#d8e9df] text-[#204d3b]' : 'bg-[#ececec] text-[#3a3a3a]')}>{on ? 'Connected' : 'Not connected'}</span>
          </h2>
          <p className="mt-1 text-sm text-muted">
            Let your own Claude (Claude Code) read your project on your computer and fill in this form for you. It shows you what it wrote and only saves a draft when you say OK. Nothing goes on the website until our team approves it.
          </p>
          {on && data.key && !fresh && (
            <p className="mt-2 text-xs text-muted">
              Key <span className="font-mono">{data.key.prefix}…</span> made {timeAgo(data.key.createdAt)} · {data.key.lastUsedAt ? `last used ${timeAgo(data.key.lastUsedAt)}` : 'not used yet'}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={create} loading={busy === 'create'} disabled={!data || !!busy}>
            {on ? 'Make a new key' : 'Create my key'}
          </Button>
          {on && (
            <Button size="sm" variant="secondary" onClick={turnOff} loading={busy === 'off'} disabled={!!busy}>
              Turn off
            </Button>
          )}
          {!fresh && (
            <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? 'Hide steps' : 'How it works'}
            </Button>
          )}
        </div>
      </div>

      {fresh && (
        <div className="mt-4 grid gap-3 rounded-2xl border border-[#cfe5a8] bg-[#f3fae4] p-4" role="status">
          <p className="text-sm font-semibold text-[#263b20]">Your key is ready. Copy the command now: for your safety we only show it once.</p>
          <CopyBox label="Command to paste in a terminal" value={fresh.command} copyLabel="Copy command" testId="claude-command" />
          <CopyBox label="Only the key (if you need it on its own)" value={fresh.secret} copyLabel="Copy key" testId="claude-key" />
          <p className="text-xs text-[#5a4716]">Keep it private. Anyone with this key can change the draft of {productName}. If it gets out, press “Make a new key”.</p>
        </div>
      )}

      {(open || fresh) && (
        <ol className="mt-4 grid list-decimal gap-2 pl-5 text-sm marker:font-semibold">
          <li>Open a terminal in your project folder (the folder with your product’s code).</li>
          <li>
            Paste the command{fresh ? ' above' : ' you get with “Create my key”'} and press Enter. You only do this once.
            {!fresh && data?.command && <code className="mt-1 block rounded-lg bg-sage/70 px-2 py-1 font-mono text-xs break-all">{data.command}</code>}
          </li>
          <li>
            Start Claude by typing <code className="rounded bg-sage/70 px-1.5 font-mono text-xs">claude</code> and pressing Enter.
          </li>
          <li className="grid gap-1.5">
            <span>Say:</span>
            <CopyBox value={PROMPT} copyLabel="Copy" />
          </li>
          <li>
            Claude shows you the draft. Check it and tell it to save. Then come back here, press{' '}
            <button type="button" className="font-semibold underline" onClick={onReload}>
              Load what Claude saved
            </button>
            , look it over, and press <strong>Send for review</strong> (or ask Claude to send it).
          </li>
        </ol>
      )}
      {!fresh && on && !open && (
        <p className="mt-3 text-sm">
          Claude saved a draft?{' '}
          <button type="button" className="font-semibold underline" onClick={onReload}>
            Load what Claude saved
          </button>
        </p>
      )}
    </section>
  );
}
