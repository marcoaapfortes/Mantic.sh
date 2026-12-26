const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { SessionManager } = require('../dist/session-manager.js');
const { version } = require('../package.json');

function fixture(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mantic-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
}

test('CLI reports the package version', () => {
    const output = execFileSync(process.execPath, ['dist/index.js', '--version']);
    assert.equal(output.toString().trim(), version);
});

test('MCP reports the package version and passes search input literally', async t => {
    const cwd = fixture(t);
    fs.writeFileSync(path.join(cwd, 'widget.ts'), 'export const widget = 1;');
    const client = new Client({ name: 'test', version });
    t.after(() => client.close());
    await client.connect(new StdioClientTransport({
        command: process.execPath, args: [path.resolve('dist/mcp-server.js')], cwd,
    }));
    assert.equal(client.getServerVersion().version, version);
    for (const query of ['widget', '--version', 'widget "quoted" $HOME']) {
        const response = await client.callTool({ name: 'search_files', arguments: { query, cwd } });
        const text = response.content[0].text;
        assert.ok(!response.isError, text);
        assert.ok(text.includes(query), text);
        if (query === 'widget') assert.match(text, /widget\.ts/);
    }
});

test('session names never become filesystem paths', async t => {
    const cwd = fixture(t);
    const manager = new SessionManager(cwd);
    const session = await manager.startSession('topic/one');
    assert.equal((await manager.loadSession('topic/one')).metadata.id, session.metadata.id);
    const outside = path.join(cwd, 'outside.json');
    fs.writeFileSync(outside, JSON.stringify(session));
    assert.equal(await manager.loadSession('../../outside'), null);
    await manager.deleteSession('../../outside');
    assert.ok(fs.existsSync(outside));
});
