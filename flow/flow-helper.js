// Injected into the Google Flow page by inkflow.mjs. Fills the prompt box,
// submits, waits for new images, and reads image bytes. Exposes window.__inkflow.
(() => {
  // (re)define every time so updates apply without reloading Flow

  const DEFAULTS = { promptInput: 'textarea, [contenteditable="true"]', submitButton: '', resultImage: 'img' };
  const ERROR_RE = /(couldn.t generate|could not generate|failed to generate|violat|policy|something went wrong)/gi;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sel = (s, k) => (s && s[k]) || DEFAULTS[k];

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function findPromptInput(s) {
    let best = null, bestScore = -Infinity;
    for (const el of [...document.querySelectorAll(sel(s, 'promptInput'))].filter(visible)) {
      const r = el.getBoundingClientRect();
      const hint = ((el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' +
        (el.dataset.placeholder || '')).toLowerCase();
      let sc = Math.min(r.width * r.height, 200000) / 10000;
      if (/prompt|describe|create|generate|imagine|what do you want/.test(hint)) sc += 50;
      if (el.tagName === 'TEXTAREA') sc += 10;
      if (sc > bestScore) { bestScore = sc; best = el; }
    }
    return best;
  }

  const labelOf = el => ((el.getAttribute('aria-label') || '') + ' ' + (el.title || '') + ' ' + (el.innerText || '')).toLowerCase();

  function findSubmit(s, input) {
    if (sel(s, 'submitButton')) return document.querySelector(sel(s, 'submitButton'));
    const ir = input ? input.getBoundingClientRect() : null;
    let best = null, bestScore = 0;
    for (const b of [...document.querySelectorAll('button, [role="button"]')].filter(visible)) {
      const t = labelOf(b);
      let sc = 0;
      if (/\b(create|generate|send|submit|run)\b/.test(t)) sc += 5;
      if (/arrow_forward|arrow_upward|\bsend\b/.test(t)) sc += 4;
      if (/(cancel|delete|close|settings|menu|download|more_vert|\badd\b|upload|share|back)/.test(t)) sc -= 6;
      if (ir) {
        const r = b.getBoundingClientRect();
        sc += Math.max(0, 4 - Math.hypot(r.left + r.width / 2 - ir.right, r.top + r.height / 2 - ir.bottom) / 100);
      }
      if (sc > bestScore) { bestScore = sc; best = b; }
    }
    return bestScore >= 4 ? best : null;
  }

  function setPrompt(el, text) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return el.value === text;
    }
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
    if ((el.innerText || '').trim().length < Math.min(text.length, 50) * 0.8) {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
    return (el.innerText || '').trim().length > 0;
  }

  const keyOf = src => (src || '').split('?')[0];
  const allKeys = s => new Set([...document.querySelectorAll(sel(s, 'resultImage'))].map(i => keyOf(i.currentSrc || i.src)).filter(Boolean));
  const loaded = s => [...document.querySelectorAll(sel(s, 'resultImage'))]
    .filter(i => i.complete && i.naturalWidth >= 256 && visible(i)).map(i => i.currentSrc || i.src).filter(Boolean);
  const errorCount = () => ((document.body.innerText || '').match(ERROR_RE) || []).length;

  async function generate({ prompt, timeoutMs, selectors, expectCount }) {
    const input = findPromptInput(selectors);
    if (!input) return { ok: false, error: 'Prompt box not found (set selectors.promptInput in config.json).' };
    const before = allKeys(selectors);
    const errBefore = errorCount();
    if (!setPrompt(input, prompt)) return { ok: false, error: 'Could not type into the prompt box.' };
    await sleep(600);
    const btn = findSubmit(selectors, input);
    if (btn) {
      for (let i = 0; i < 25 && (btn.disabled || btn.getAttribute('aria-disabled') === 'true'); i++) await sleep(200);
      btn.click();
    } else {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    }
    const start = Date.now();
    let last = '', stable = 0;
    while (Date.now() - start < timeoutMs) {
      await sleep(1000);
      if (errorCount() > errBefore) return { ok: false, error: 'Flow showed an error / policy message.' };
      const fresh = [...new Set(loaded(selectors).filter(x => !before.has(keyOf(x))))];
      if (!fresh.length) continue;
      const sig = fresh.join('|');
      stable = sig === last ? stable + 1 : 0;
      last = sig;
      if ((fresh.length >= expectCount && stable >= 3) || stable >= 10) return { ok: true, srcs: fresh };
    }
    return { ok: false, error: `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for images.` };
  }

  async function fetchB64(src) {
    const r = await fetch(src, { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
    return { type: blob.type, b64: dataUrl.split(',')[1] };
  }

  function detect(selectors) {
    const input = findPromptInput(selectors);
    const btn = findSubmit(selectors, input);
    for (const [el, c] of [[input, '#22c55e'], [btn, '#ef4444']]) {
      if (!el) continue;
      const old = el.style.outline;
      el.style.outline = `4px solid ${c}`;
      setTimeout(() => { el.style.outline = old; }, 6000);
    }
    return {
      input: input ? `${input.tagName.toLowerCase()} (${input.getAttribute('placeholder') || input.getAttribute('aria-label') || 'no label'})` : null,
      button: btn ? (labelOf(btn).trim().slice(0, 60) || btn.tagName.toLowerCase()) : null,
      images: loaded(selectors).length
    };
  }

  let snap = null;
  // Flow's grid is virtualized: old images leave and re-enter the DOM, so remember every src ever seen on this page.
  const SEEN = window.__inkflowSeen = window.__inkflowSeen || new Set();
  function snapshot(selectors) { for (const k of allKeys(selectors)) SEEN.add(k); snap = { before: SEEN, err: errorCount() }; return true; }
  function markSeen(srcs) { for (const x of srcs || []) SEEN.add(keyOf(x)); return true; }

  async function wait({ timeoutMs, selectors, expectCount }) {
    const { before, err } = snap || { before: new Set(), err: 0 };
    const start = Date.now();
    let last = '', stable = 0;
    while (Date.now() - start < timeoutMs) {
      await sleep(1000);
      if (errorCount() > err) return { ok: false, error: 'Flow showed an error / policy message.' };
      const fresh = [...new Set(loaded(selectors).filter(x => !before.has(keyOf(x))))];
      if (!fresh.length) continue;
      const sig = fresh.join('|');
      stable = sig === last ? stable + 1 : 0;
      last = sig;
      if ((fresh.length >= expectCount && stable >= 3) || stable >= 10) return { ok: true, srcs: fresh };
    }
    return { ok: false, error: `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for images.` };
  }

  // After a result is taken, wait until Flow stops adding images (extra variations / slow loads), so a late image
  // of THIS prompt can't show up as "new" for the NEXT prompt (that was the n+1 image on n prompt shift).
  async function settle({ selectors, quietMs, maxMs }) {
    const start = Date.now();
    let n = -1, since = Date.now();
    while (Date.now() - start < maxMs) {
      await sleep(1000);
      const c = loaded(selectors).length;
      if (c !== n) { n = c; since = Date.now(); }
      else if (Date.now() - since >= quietMs) break;
    }
    return true;
  }

  window.__inkflow = { generate, fetchB64, detect, snapshot, wait, settle, markSeen };
})();
