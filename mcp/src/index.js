#!/usr/bin/env node
// MAAC0 MCP server (stdio). Lets an AI assistant read a product project (website or local folder) and create or
// update the matching product on the MAAC0 website. See docs/MCP.md.
//
// Config (environment variables):
//   MAAC0_URL       website address (default https://maac0-website.vercel.app)
//   MAAC0_EMAIL     email of the MAAC0 team member the assistant signs in as (use a limited access level)
//   MAAC0_PASSWORD  that member's password (kept in memory only, never printed)
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Maac0Client, Maac0Error, configFromEnv } from './client.js';
import { tools, runTool, createState } from './tools.js';

export function createServer({ env = process.env, fetch } = {}) {
  let client = null;
  let configError = null;
  try {
    const cfg = configFromEnv(env);
    client = new Maac0Client({ ...cfg, fetch });
  } catch (err) {
    configError = err;
  }
  const state = createState();

  const server = new McpServer(
    { name: 'maac0', version: '1.0.0' },
    {
      instructions:
        'Tools for the MAAC0 website (a catalogue of the team\'s software products). Typical flow: read a product with ' +
        'maac0_read_website (a URL) or maac0_read_project_folder (a local folder), show the draft to the user and fill gaps ' +
        '(category via maac0_list_categories, stage, website address), then save it with maac0_import_product. Check ' +
        'maac0_list_products first so an existing product is updated (productId) instead of duplicated. New products are ' +
        'always hidden; never claim something is live. Nothing can be deleted or made live from here — a person does that ' +
        'in the MAAC0 admin. Relay results in plain language and always include the admin link the tool returns.',
    },
  );

  for (const t of tools) {
    server.registerTool(
      t.name,
      { title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, ...t.annotations } },
      async (args) => {
        if (!client && t.name !== 'maac0_read_project_folder') {
          return { content: [{ type: 'text', text: configError?.message || 'MAAC0 is not configured.' }], isError: true };
        }
        return runTool(t.name, args, { client, state });
      },
    );
  }
  return server;
}

async function main() {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  // stdout carries the protocol; anything for humans goes to stderr.
  const { baseUrl } = (() => {
    try {
      return configFromEnv();
    } catch (err) {
      return { baseUrl: err instanceof Maac0Error ? `(invalid MAAC0_URL)` : '?' };
    }
  })();
  console.error(`maac0 MCP server ready (website: ${baseUrl}; signs in as ${process.env.MAAC0_EMAIL ? 'the configured MAAC0_EMAIL' : 'NOBODY — set MAAC0_EMAIL / MAAC0_PASSWORD'})`);
}

const isMain = (() => {
  try {
    const a = realpathSync(fileURLToPath(import.meta.url));
    const b = process.argv[1] ? realpathSync(path.resolve(process.argv[1])) : '';
    return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
})();
if (isMain) {
  main().catch((err) => {
    console.error(`maac0 MCP server failed to start: ${err?.message || err}`);
    process.exit(1);
  });
}
