// Loading must release its lock and leave a visible recovery path after rejection.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const loadMarkup = '<b id="loadt">Loading</b><div><i id="loadb"></i></div>';

await session(async (page, ready, errors) => {
  await ready();
  await page.evaluate(() => addEventListener('unhandledrejection', event => event.preventDefault()));

  const failed = await page.evaluate(async () => {
    const G = window.__game, warm = G.warmShaders;
    G.warmShaders = async () => { throw new Error('QA injected warm-shader rejection'); };
    let rejected = '';
    try { await document.getElementById('go').onclick(); }
    catch (e) { rejected = e.message; }
    G.warmShaders = warm;
    const load = document.getElementById('load');
    return {
      rejected,
      loading: G.loading,
      busy: document.body.classList.contains('busy'),
      overlayVisible: !load.hidden,
      reload: !!load.querySelector('button'),
      message: document.getElementById('loadt').textContent,
    };
  });
  console.log('failed load state', JSON.stringify(failed));
  assert.equal(failed.rejected, '', 'the start action should handle the rejected load');
  assert.equal(failed.loading, false, 'Game.load left its loading flag set');
  assert.equal(failed.busy, false, 'Game.load left the page busy');
  assert.equal(failed.overlayVisible, true, 'a failed load should remain visible');
  assert.equal(failed.reload, true, 'a failed load should offer a reload action');

  const recovered = await page.evaluate(async markup => {
    const G = window.__game, load = document.getElementById('load');
    load.innerHTML = markup;
    load.hidden = true;
    await document.getElementById('go').onclick();
    return {state: G.state, loading: G.loading, overlayHidden: load.hidden, player: !!G.player};
  }, loadMarkup);
  console.log('load retry state', JSON.stringify(recovered));
  assert.equal(recovered.state, 'play', 'start remained locked after the rejected load');
  assert.equal(recovered.loading, false);
  assert.equal(recovered.overlayHidden, true);
  assert.equal(recovered.player, true);

  const preview = await page.evaluate(async markup => {
    const G = window.__game, original = G.load;
    let calls = 0;
    G.load = async function () { if (++calls === 1) throw new Error('QA injected preview rejection'); };
    document.getElementById('mfree').onclick();
    await new Promise(resolve => setTimeout(resolve, 0));
    const firstCalls = calls, firstRecovery = !!document.querySelector('#load button');
    const load = document.getElementById('load');
    load.innerHTML = markup;
    load.hidden = true;
    document.getElementById('mcamp').onclick();
    await new Promise(resolve => setTimeout(resolve, 0));
    const retryCalls = calls;
    G.load = original;
    return {firstCalls, firstRecovery, retryCalls};
  }, loadMarkup);
  console.log('preview retry state', JSON.stringify(preview));
  assert.equal(preview.firstCalls, 1);
  assert.equal(preview.firstRecovery, true, 'preview failure did not show a recovery action');
  assert.equal(preview.retryCalls, 2, 'preview remained locked after the rejected load');

  const opening = await page.evaluate(async markup => {
    const G = window.__game, original = G.load;
    let calls = 0;
    G.load = async function (id) {
      if (++calls === 1) throw new Error('QA injected opening rejection');
      this.title = {phase: 'idle'};
    };
    let firstRejected = false;
    try { await document.getElementById('replay').onclick(); }
    catch { firstRejected = true; }
    const firstCalls = calls;
    const load = document.getElementById('load');
    load.innerHTML = markup;
    load.hidden = true;
    let retryRejected = false;
    try { await document.getElementById('replay').onclick(); }
    catch { retryRejected = true; }
    const retryCalls = calls;
    G.load = original;
    return {firstCalls, retryCalls, firstRejected, retryRejected};
  }, loadMarkup);
  console.log('opening retry state', JSON.stringify(opening));
  assert.equal(opening.firstCalls, 1);
  assert.equal(opening.firstRejected, false, 'opening leaked a rejected load promise');
  assert.equal(opening.retryCalls, 2, 'opening remained locked after the rejected load');
  assert.equal(opening.retryRejected, false);

  for (let i = errors.length - 1; i >= 0; i--) {
    if (String(errors[i]).includes('QA injected preview rejection')) errors.splice(i, 1);
  }
}, {mode: 'camp', direct: true});

console.log('PASS failed loads recover from preview, opening and start');
