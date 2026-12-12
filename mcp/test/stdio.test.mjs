// Smoke test of the real stdio handshake: spawn the server, send initialize + tools/list as raw JSON-RPC lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ENTRY = fileURLToPath(new URL('../src/index.js', import.meta.url));

test('stdio: initialize and tools/list', async () => {
  // Points at a closed local port so nothing could ever reach the real website.
  const child = spawn(process.execPath, [ENTRY], {
    env: { ...process.env, MAAC0_URL: 'http://127.0.0.1:9', MAAC0_EMAIL: 'x@example.com', MAAC0_PASSWORD: 'never-printed-pw' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => (stderr += d));
  const replies = new Map();
  let buf = '';
  const waiters = new Map();
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      replies.set(msg.id, msg);
      waiters.get(msg.id)?.(msg);
    }
  });
  const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  const reply = (id) =>
    replies.has(id)
      ? Promise.resolve(replies.get(id))
      : new Promise((resolve, reject) => {
          waiters.set(id, resolve);
          setTimeout(() => reject(new Error(`timeout waiting for ${id}; stderr: ${stderr}`)), 10000);
        });

  try {
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } });
    const init = await reply(1);
    assert.equal(init.result.serverInfo.name, 'maac0');
    assert.ok(init.result.capabilities.tools);
    assert.match(init.result.instructions, /always hidden/);
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const list = await reply(2);
    const names = list.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      'maac0_get_product',
      'maac0_import_product',
      'maac0_list_categories',
      'maac0_list_products',
      'maac0_read_project_folder',
      'maac0_read_website',
      'maac0_update_product_fields',
    ]);
    for (const t of list.result.tools) assert.ok(t.description.length > 40 && t.inputSchema.type === 'object', t.name);
    assert.ok(!names.some((n) => /delete|publish/.test(n)), 'no delete/publish tools');
    assert.ok(!stderr.includes('never-printed-pw'), 'password printed to stderr');
    assert.match(stderr, /maac0 MCP server ready/);
  } finally {
    child.kill();
  }
});
