import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('online lobby chat (persisted), live rooms, public spectators and private table lock', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'yahtzee-lobby-'));
  const port = 4593;
  const base = `http://127.0.0.1:${port}`;
  const srv = spawn('node', ['server/main.mjs'], {
    env: { ...process.env, PORT: String(port), YAHTZEE_DATA_DIR: dir, NODE_ENV: 'test' },
    stdio: 'pipe',
  });
  await new Promise((r) => setTimeout(r, 900));

  async function client() {
    let cookie = '';
    const call = async (path, body) => {
      const res = await fetch(base + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body ? { 'Content-Type': 'application/json', Origin: base } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const sc = res.headers.get('set-cookie');
      if (sc) cookie = sc.split(';')[0];
      return { status: res.status, data: await res.json() };
    };
    return { call };
  }

  try {
    const host = await client();
    const guest = await client();

    // Guest initializes session and posts in main lobby chat.
    const gHello = await guest.call('hello');
    assert.equal(gHello.status, 200);
    assert.equal(gHello.data.account, null);
    const chatRes = await guest.call('lobby-chat', { text: 'Ahoj z lobby!', nick: 'Host 99' });
    assert.equal(chatRes.status, 200);

    // Register host and create one public + one private table.
    assert.equal((await host.call('register', { login: 'host1', password: 'password1234', name: 'Host1' })).status, 200);
    const pub = await host.call('create', { mode: 'online', title: 'Veřejný stůl', listed: true });
    const priv = await host.call('create', { mode: 'online', title: 'Tajný stůl', listed: false });
    assert.equal(pub.status, 200);
    assert.equal(priv.status, 200);

    // Add 1 bot and start public table.
    const pubState0 = (await host.call(`state?code=${pub.data.code}`)).data;
    assert.equal((await host.call('action', { code: pub.data.code, t: pubState0.view.t, op: 'bots', at: 1 })).status, 200);
    const pubState1 = (await host.call(`state?code=${pub.data.code}`)).data;
    assert.equal((await host.call('action', { code: pub.data.code, t: pubState1.view.t, op: 'start' })).status, 200);

    // Guest sees both rooms in lobby list: public is watchable, private is locked.
    const hello2 = (await guest.call('hello')).data;
    assert.ok(hello2.lobbyChat.some((m) => m.text === 'Ahoj z lobby!' && m.n === 'Host 99'));
    const pubRow = hello2.rooms.find((r) => r.code === pub.data.code);
    const privRow = hello2.rooms.find((r) => r.locked);
    assert.equal(pubRow?.locked, false);
    assert.equal(pubRow?.phase, 'play');
    assert.equal(privRow?.locked, true);
    assert.equal(privRow.code, null);
    assert.equal(privRow.title, 'Soukromý stůl');
    assert.ok((await host.call('hello')).data.rooms.some(r=>r.code===priv.data.code && r.joined));

    // Guest cannot watch private room (403 locked).
    assert.equal((await guest.call('join', { code: priv.data.code, watch: true })).status, 403);

    // Guest CAN watch public playing room, can chat as spectator, CANNOT roll.
    assert.equal((await guest.call('join', { code: pub.data.code, watch: true })).status, 200);
    const specState = await guest.call(`state?code=${pub.data.code}`);
    assert.equal(specState.status, 200);
    assert.equal(specState.data.spectator, true);
    assert.equal(specState.data.view.me.canRoll, false);
    assert.equal((await guest.call('action', { code: pub.data.code, t: specState.data.view.t, op: 'chat', text: 'Fandím!', nick: 'Host 99' })).status, 200);
    assert.equal((await guest.call('action', { code: pub.data.code, t: specState.data.view.t, op: 'roll' })).status, 403);

    const afterChat = (await guest.call(`state?code=${pub.data.code}`)).data;
    assert.ok(afterChat.chat.some((m) => m.text === 'Fandím!' && m.spec === true));
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
