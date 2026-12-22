// Invoked by check_audio_browser.py against the isolated, live-mode build.
const { chromium, firefox } = require('playwright-core');
const assert = require('node:assert/strict');
const [channel, host] = process.argv.slice(2);

async function verify(page) {
  page.setDefaultTimeout(15000);
  const downloads = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/download')) {
      downloads.push({
        path: url.pathname, private: !url.search && request.headers().authorization?.startsWith('Bearer '),
      });
    }
  });
  // Hold status responses to exercise cancellation and the pre-ready UI even on fast machines.
  let gate, simulate;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== host) return route.abort();
    if (/\/media\/[\da-f-]+$/.test(url.pathname)) {
      if (simulate === 'failed') {
        const response = await route.fetch();
        return route.fulfill({ response, json: { ...await response.json(), status: 'failed' } });
      }
      await gate;
    }
    if (simulate === 'denied' && url.pathname.endsWith('/download')) {
      return route.fulfill({ status: 403 });
    }
    await route.continue();
  });
  await page.addInitScript(() => {
    window.speechCalls = 0;
    window.mediaCalls = 0;
    // Test interruption without ever opening the machine's microphone.
    window.SpeechRecognition = class {
      start() { window.stoppedBeforeMic = window.recording?.paused; this.onstart(); }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
    if (window.speechSynthesis) window.speechSynthesis.speak = () => window.speechCalls++;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === 'AUDIO') {
        window.recording = this;
        window.mediaCalls++;
        if (window.blockOnce) {
          window.blockOnce = false;
          return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
        }
      }
      return play.call(this);
    };
  });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
  const open = () => button(/Open CS302 Networks/).click();
  const picker = page.getByLabel('Narration voice').first();
  const answer = button('Play Audio Overview for answer');
  const start = async control => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/audio-overview')),
      control.click(),
    ]);
    assert.equal(response.status(), 200, await response.text());
    return response.json();
  };
  const playing = async overview => {
    await button('Pause audio overview').waitFor();
    await page.waitForFunction(() => window.recording?.currentTime > 0 && !window.recording.paused);
    assert.ok(await page.evaluate(() => recording.src.startsWith('blob:') && recording.duration > 0));
    assert.equal(downloads.at(-1).private, true);
    assert.ok(downloads.at(-1).path.endsWith('/media/' + overview.artifact_id + '/download'));
    assert.equal(await page.evaluate(() => window.speechCalls), 0);
  };

  await page.goto(host);
  await page.locator('input[type=email]').fill('audio-probe@campus.edu');
  await page.locator('input[type=password]').fill('Pass123!');
  await page.locator('button[type=submit]').click();
  await open();
  const initialVoice = await picker.inputValue();
  let release;
  gate = new Promise(resolve => { release = resolve; });
  const pending = await start(answer);
  assert.equal(pending.status, 'pending');
  await page.getByText('Preparing audio…').first().waitFor();
  assert.equal(await page.getByText(/Audio Overview ready|Audio Ready/i).count(), 0);
  assert.equal(await page.evaluate(() => window.mediaCalls + window.speechCalls), 0);
  await button('Cancel audio').click();
  release();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.mediaCalls + window.speechCalls), 0);

  const reused = await start(answer);
  assert.equal(reused.cached, true);
  assert.equal(reused.artifact_id, pending.artifact_id);
  await playing(reused);
  for (const speed of [1.25, 1.5, 1]) {
    await button(speed === 1 ? '1.0x' : speed + 'x').click();
    assert.equal(await page.evaluate(() => recording.playbackRate), speed);
  }
  await button('Pause audio overview').click();
  await button('Resume audio overview').click();
  await button('Replay audio overview').click();
  await playing(reused);
  assert.equal(downloads.length, 1);

  const notebook = page.url();
  assert.match(new URL(notebook).pathname, /^\/learn\/[a-z0-9-]+$/i);
  await page.reload();
  await button('Replay audio overview').waitFor();
  assert.equal(page.url(), notebook);
  await page.evaluate(() => { window.blockOnce = true; });
  const restored = await start(button('Replay audio overview'));
  assert.equal(restored.artifact_id, pending.artifact_id);
  await button('Resume audio overview').click();
  await playing(restored);
  await button('Interrupt speech and ask').click();
  await button('Stop voice input').click();
  assert.equal(await page.evaluate(() => window.stoppedBeforeMic), true);
  await button('Split PDF Workspace').click();
  const split = await start(button('Replay audio overview'));
  assert.equal(split.artifact_id, pending.artifact_id);
  await playing(split);

  const voices = await picker.locator('option').evaluateAll(nodes => nodes.map(n => n.value));
  if (voices.length > 1) {
    const other = voices.find(id => id !== initialVoice);
    await picker.selectOption(other);
    const changed = await start(button('Play audio overview'));
    assert.notEqual(changed.artifact_id, pending.artifact_id);
    assert.equal(changed.voice_id, other);
    await playing(changed);
    const splitUrl = page.url();
    await page.reload();
    await button('Replay audio overview').waitFor();
    assert.equal(page.url(), splitUrl);
    await button(/Notebook 3-Pane Studio/).click();
    await page.waitForFunction(id => [...document.querySelectorAll('select')].some(el => el.value === id), other);
    assert.equal(await picker.inputValue(), other);
  } else {
    await button(/Notebook 3-Pane Studio/).click();
  }
  await page.getByLabel('Audio overview focus').first().fill('TCP');
  const studio = await start(button('Play Audio Overview'));
  assert.equal(studio.message_id, null);
  assert.equal(studio.source_count, 1);
  assert.equal(studio.voice_id, await picker.inputValue());
  await playing(studio);
  await button('Stop spoken audio overview').click();
  simulate = 'denied';
  await answer.click();
  await button('Retry audio').waitFor();
  assert.equal(await button('Use browser voice').count(), 0);
  simulate = 'failed';
  await button('Retry audio').click();
  await page.getByText(/Narration failed/).first().waitFor();
  assert.equal(await page.evaluate(() => window.speechCalls), 0);
  if (await page.evaluate(() => Boolean(window.speechSynthesis))) {
    await button('Use browser voice').click();
    await page.waitForFunction(() => window.speechCalls === 1);
    await button('Stop spoken audio overview').click();
  }
  simulate = null;
  const before = await page.evaluate(() => window.mediaCalls);
  gate = new Promise(resolve => { release = resolve; });
  await start(answer);
  await button('Back to CampusDocs Workspaces Home').click();
  await button(/Open Other course/).click();
  release();
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.mediaCalls), before);
  assert.equal(await button('Replay audio overview').count(), 0);
  assert.deepEqual(errors, []);
  console.log(channel, page.context().browser().version(), 'PASS', voices, downloads.length - 1, 'authenticated WAVs');
}

(async () => {
  const browser = channel === 'firefox' ? await firefox.launch() : await chromium.launch({ channel });
  try {
    await verify(await browser.newPage({ viewport: { width: 1500, height: 900 } }));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
