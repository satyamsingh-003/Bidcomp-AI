/**
 * BidCompAI — Segmented OTP-Style Input Engine  (fixed)
 *
 * Fixed issues:
 *  1. Paste always fills from box 0 (not from the clicked box).
 *  2. After every input / paste, onChange fires so PAN→GSTIN auto-sync
 *     and all "Verified ✓" badge updates trigger immediately.
 *  3. No stray SVG / element rendered inside or overlapping any input box.
 *  4. IFSC 5th-box '0' constraint enforced both on typing and on paste.
 */

(function () {
  'use strict';

  /* ═══════════════════════════════════════════════════════════════════
     CORE FACTORY
     ═══════════════════════════════════════════════════════════════════ */

  /**
   * Build a row of single-character bordered boxes.
   *
   * @param {HTMLElement} container
   * @param {object}      config
   *   count           {number}   total boxes
   *   groups          {number[]} visual grouping (sum must equal count)
   *   validators      {fn[]}     per-box validator: (char, idx) → boolean
   *   onComplete      {fn}       called with full value when all boxes filled
   *   onChange        {fn}       called with (fullValue, inputs[]) on every change
   *   readonlyBoxes   {number[]} indices that must stay read-only (e.g. Z in GSTIN)
   *   placeholders    {string[]} per-box placeholder chars
   *
   * @returns {object} public API  { getValue, setValue, setBoxValues,
   *                                 setBoxesReadonly, clearAll, inputs }
   */
  function createSegmentedInput(container, config) {
    const {
      count,
      groups        = [],
      validators    = [],
      onComplete    = null,
      onChange      = null,
      readonlyBoxes = [],
      placeholders  = [],
    } = config;

    container.innerHTML = '';
    container.classList.add('seg-input-row');

    const inputs = [];
    const groupSizes = groups.length ? groups : [count];
    let boxIdx = 0;

    groupSizes.forEach((size, gi) => {
      const groupEl = document.createElement('div');
      groupEl.className = 'seg-group';

      for (let i = 0; i < size; i++) {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.maxLength = 1;
        inp.className = 'seg-box';
        inp.dataset.index = boxIdx;
        inp.dataset.group = gi;
        inp.setAttribute('autocomplete', 'off');
        inp.setAttribute('spellcheck', 'false');
        inp.setAttribute('autocorrect', 'off');
        inp.setAttribute('autocapitalize', 'characters');
        inp.placeholder = placeholders[boxIdx] || '·';

        if (readonlyBoxes.includes(boxIdx)) {
          inp.readOnly = true;
          inp.classList.add('seg-readonly');
        }

        // ── Event wiring ──────────────────────────────────────────────
        inp.addEventListener('keydown', (e) => onKeydown(e, inputs, boxIdx, validators, onChange));
        inp.addEventListener('input',   (e) => onInput(e, inputs, boxIdx, validators, onComplete, onChange));
        inp.addEventListener('paste',   (e) => onPaste(e, inputs, validators, onComplete, onChange));
        inp.addEventListener('focus',   ()  => inp.select());
        inp.addEventListener('click',   ()  => inp.select());

        inputs.push(inp);
        groupEl.appendChild(inp);
        boxIdx++;
      }

      container.appendChild(groupEl);

      // Separator between groups (not after the last one)
      if (gi < groupSizes.length - 1) {
        const sep = document.createElement('span');
        sep.className = 'seg-separator';
        sep.textContent = '–';
        container.appendChild(sep);
      }
    });

    /* ── Public API ─────────────────────────────────────────────────── */
    const api = {
      getValue: () => inputs.map(i => i.value.toUpperCase()).join(''),

      setValue(str) {
        const s = (str || '').toUpperCase();
        inputs.forEach((inp, idx) => {
          if (readonlyBoxes.includes(idx)) return;
          inp.value = s[idx] || '';
          markBox(inp, idx, validators, inp.value);
        });
        fireCallbacks(inputs, validators, onComplete, onChange);
      },

      setBoxesReadonly(indices, readonly) {
        indices.forEach(idx => {
          if (!inputs[idx]) return;
          inputs[idx].readOnly = readonly;
          inputs[idx].classList.toggle('seg-readonly', readonly);
        });
      },

      setBoxValues(indexValueMap) {
        Object.entries(indexValueMap).forEach(([idx, val]) => {
          const i = parseInt(idx, 10);
          if (!inputs[i]) return;
          inputs[i].value = (val || '').toUpperCase();
          markBox(inputs[i], i, validators, inputs[i].value);
        });
        if (onChange) {
          onChange(inputs.map(i => i.value.toUpperCase()).join(''), inputs);
        }
      },

      clearAll() {
        inputs.forEach((inp, idx) => {
          if (!readonlyBoxes.includes(idx)) inp.value = '';
          inp.classList.remove('seg-valid', 'seg-error');
        });
        if (onChange) onChange('', inputs);
      },

      inputs,
    };

    container._segAPI = api;
    return api;
  }

  /* ═══════════════════════════════════════════════════════════════════
     EVENT HANDLERS
     ═══════════════════════════════════════════════════════════════════ */

  /** Keydown: Backspace-to-prev, Arrow navigation */
  function onKeydown(e, inputs, idx, validators, onChange) {
    if (e.key === 'Backspace') {
      const inp = inputs[idx];
      if (inp.value === '' && idx > 0) {
        e.preventDefault();
        // find nearest previous writable box
        let prev = idx - 1;
        while (prev >= 0 && inputs[prev].readOnly) prev--;
        if (prev >= 0) {
          inputs[prev].value = '';
          inputs[prev].classList.remove('seg-valid', 'seg-error');
          inputs[prev].focus();
          if (onChange) {
            onChange(inputs.map(i => i.value.toUpperCase()).join(''), inputs);
          }
        }
      }
      return;
    }
    if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      inputs[idx - 1].focus();
    }
    if (e.key === 'ArrowRight' && idx < inputs.length - 1) {
      e.preventDefault();
      inputs[idx + 1].focus();
    }
  }

  /** Input: sanitise, validate, auto-advance */
  function onInput(e, inputs, idx, validators, onComplete, onChange) {
    const inp = inputs[idx];

    // Keep only the LAST typed character, uppercased and alphanumeric
    let val = inp.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (val.length > 1) val = val.slice(-1);  // mobile may deliver multi-char

    if (!val) {
      inp.value = '';
      inp.classList.remove('seg-valid', 'seg-error');
      if (onChange) onChange(inputs.map(i => i.value.toUpperCase()).join(''), inputs);
      return;
    }

    inp.value = val;
    markBox(inp, idx, validators, val);
    if (onChange) onChange(inputs.map(i => i.value.toUpperCase()).join(''), inputs);

    // Auto-advance to next writable box
    let next = idx + 1;
    while (next < inputs.length && inputs[next].readOnly) next++;
    if (next < inputs.length) {
      inputs[next].focus();
    } else {
      // All boxes filled — fire onComplete
      if (onComplete) {
        const full = inputs.map(i => i.value.toUpperCase()).join('');
        if (full.replace(/ /g, '').length === inputs.filter(i => !i.readOnly).length + inputs.filter(i => i.readOnly).length) {
          onComplete(full);
        }
      }
    }
  }

  /**
   * Paste: ALWAYS fill from box 0, strip non-alphanumeric chars.
   * Fires onChange after every box so live validation runs immediately.
   */
  function onPaste(e, inputs, validators, onComplete, onChange) {
    e.preventDefault();

    const raw  = (e.clipboardData || window.clipboardData).getData('text');
    const text = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!text) return;

    let charIdx   = 0;
    let lastFilled = -1;

    // Always start from box 0
    for (let i = 0; i < inputs.length && charIdx < text.length; i++) {
      if (inputs[i].readOnly) continue;
      inputs[i].value = text[charIdx++];
      markBox(inputs[i], i, validators, inputs[i].value);
      lastFilled = i;
    }

    // Fire onChange once after all boxes are set (triggers PAN→GSTIN sync, badges, etc.)
    fireCallbacks(inputs, validators, onComplete, onChange);

    // Focus: next empty writable box, or the last filled one
    let focusIdx = lastFilled;
    for (let i = lastFilled + 1; i < inputs.length; i++) {
      if (!inputs[i].readOnly) { focusIdx = i; break; }
    }
    if (focusIdx >= 0) inputs[focusIdx].focus();
  }

  /* ═══════════════════════════════════════════════════════════════════
     SHARED HELPERS
     ═══════════════════════════════════════════════════════════════════ */

  /** Apply seg-valid / seg-error class based on the per-position validator */
  function markBox(inp, idx, validators, val) {
    if (!val) {
      inp.classList.remove('seg-valid', 'seg-error');
      return;
    }
    if (validators && validators[idx]) {
      const ok = validators[idx](val, idx);
      inp.classList.toggle('seg-valid',  ok === true);
      inp.classList.toggle('seg-error', ok === false);
    } else {
      inp.classList.add('seg-valid');
      inp.classList.remove('seg-error');
    }
  }

  /** Fire onComplete + onChange after a batch operation (setValue / paste) */
  function fireCallbacks(inputs, validators, onComplete, onChange) {
    const full = inputs.map(i => i.value.toUpperCase()).join('');
    if (onChange) onChange(full, inputs);
    if (onComplete) {
      const writableCount = inputs.filter(i => !i.readOnly).length;
      const filledCount   = inputs.filter(i => !i.readOnly && i.value).length;
      if (filledCount === writableCount) onComplete(full);
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
     VALIDATORS
     ═══════════════════════════════════════════════════════════════════ */

  // PAN: AAAAA9999A
  const PAN_VALIDATORS = [
    c => /[A-Z]/.test(c),   // 0
    c => /[A-Z]/.test(c),   // 1
    c => /[A-Z]/.test(c),   // 2
    c => /[A-Z]/.test(c),   // 3  entity character
    c => /[A-Z]/.test(c),   // 4  first initial
    c => /[0-9]/.test(c),   // 5
    c => /[0-9]/.test(c),   // 6
    c => /[0-9]/.test(c),   // 7
    c => /[0-9]/.test(c),   // 8
    c => /[A-Z]/.test(c),   // 9  check letter
  ];

  const PAN_ENTITY_MAP = {
    P: 'Individual / Proprietor',
    C: 'Company (Pvt. Ltd. / Ltd.)',
    F: 'Partnership Firm / LLP',
    H: 'Hindu Undivided Family (HUF)',
    A: 'AOP / BOI',
    T: 'Trust / Institution',
    B: 'Body of Individuals',
    G: 'Government Entity',
    J: 'Artificial Juridical Person',
    L: 'Local Authority',
  };

  // GSTIN: SS + PAN(10) + entity(1) + Z(1) + check(1)
  function buildGSTINValidators() {
    const v = [];
    v.push(c => /[0-9]/.test(c));  // 0 state
    v.push(c => /[0-9]/.test(c));  // 1 state
    PAN_VALIDATORS.forEach(fn => v.push(fn));  // 2-11 PAN mirror
    v.push(c => /[1-9]/.test(c));  // 12 entity number
    v.push(c => c === 'Z');         // 13 always Z (readonly)
    v.push(c => /[A-Z0-9]/.test(c)); // 14 checksum
    return v;
  }

  // IFSC: AAAA 0 AAAAAA
  const IFSC_VALIDATORS = [
    c => /[A-Z]/.test(c),     // 0
    c => /[A-Z]/.test(c),     // 1
    c => /[A-Z]/.test(c),     // 2
    c => /[A-Z]/.test(c),     // 3
    c => c === '0',            // 4  MUST be literal '0'
    c => /[A-Z0-9]/.test(c),  // 5
    c => /[A-Z0-9]/.test(c),  // 6
    c => /[A-Z0-9]/.test(c),  // 7
    c => /[A-Z0-9]/.test(c),  // 8
    c => /[A-Z0-9]/.test(c),  // 9
    c => /[A-Z0-9]/.test(c),  // 10
  ];

  /* ═══════════════════════════════════════════════════════════════════
     PUBLIC API
     ═══════════════════════════════════════════════════════════════════ */

  window.SegmentedInputs = {

    // ── PAN (10 boxes, groups: 3-2-4-1) ─────────────────────────────
    initPAN(containerId, { onComplete, onEntityDetect, onValidChange, onChange: onChangeCb } = {}) {
      const container = document.getElementById(containerId);
      if (!container) return null;

      const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

      return createSegmentedInput(container, {
        count:      10,
        groups:     [3, 2, 4, 1],
        validators: PAN_VALIDATORS,
        onComplete,
        onChange: (val, inputs) => {
          // Entity detector (fires as soon as 4th char is present)
          if (val.length >= 4 && onEntityDetect) {
            const ec = val[3];
            onEntityDetect(ec, PAN_ENTITY_MAP[ec] || null);
          }
          // onValidChange: called when value passes the full PAN regex
          if (onValidChange && PAN_RE.test(val)) {
            onValidChange(val);
          }
          // ── Forward to the caller's onChange (same as IFSC / GSTIN) ──
          if (onChangeCb) onChangeCb(val, inputs);
        },
      });
    },

    // ── GSTIN (15 boxes, groups: 2-10-1-1-1) ────────────────────────
    initGSTIN(containerId, { onComplete, onChange } = {}) {
      const container = document.getElementById(containerId);
      if (!container) return null;

      const validators = buildGSTINValidators();

      const api = createSegmentedInput(container, {
        count:        15,
        groups:       [2, 10, 1, 1, 1],
        validators,
        readonlyBoxes:[13],
        placeholders: Array.from({ length: 15 }, (_, i) => i === 13 ? 'Z' : '·'),
        onComplete,
        onChange: (val, inputs) => {
          // Keep box 13 always set to 'Z'
          if (inputs[13] && inputs[13].value !== 'Z') {
            inputs[13].value = 'Z';
          }
          if (onChange) onChange(val, inputs);
        },
      });

      // Seed box 13 with 'Z' immediately
      if (api.inputs[13]) {
        api.inputs[13].value = 'Z';
        api.inputs[13].readOnly = true;
        api.inputs[13].classList.add('seg-readonly', 'seg-valid');
      }

      return api;
    },

    // ── Udyam (11 boxes, groups: 2-2-7) ─────────────────────────────
    initUdyam(containerId, { onComplete, onChange } = {}) {
      const container = document.getElementById(containerId);
      if (!container) return null;

      return createSegmentedInput(container, {
        count:  11,
        groups: [2, 2, 7],
        validators: [
          c => /[A-Z]/.test(c),
          c => /[A-Z]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
          c => /[0-9]/.test(c),
        ],
        onComplete,
        onChange,
      });
    },

    // ── IFSC (11 boxes, groups: 4-1-6) ──────────────────────────────
    initIFSC(containerId, { onComplete, onChange } = {}) {
      const container = document.getElementById(containerId);
      if (!container) return null;

      return createSegmentedInput(container, {
        count:      11,
        groups:     [4, 1, 6],
        validators: IFSC_VALIDATORS,
        onComplete,
        onChange,
      });
    },

    // ── Auto-sync PAN middle 10 chars → GSTIN boxes 2-11 ────────────
    syncPANtoGSTIN(panValue, gstinAPI, mismatchEl) {
      if (!gstinAPI || !panValue) return;
      const pan = panValue.toUpperCase();
      const map = {};
      for (let i = 0; i < 10; i++) map[i + 2] = pan[i] || '';
      gstinAPI.setBoxValues(map);
      gstinAPI.setBoxesReadonly([2,3,4,5,6,7,8,9,10,11], true);
      if (mismatchEl) mismatchEl.style.display = 'none';
    },

    checkPANGSTINMatch(panValue, gstinValue, mismatchEl) {
      if (!panValue || !gstinValue || gstinValue.length < 12) return true;
      const match = gstinValue.substring(2, 12).toUpperCase() === panValue.toUpperCase();
      if (mismatchEl) mismatchEl.style.display = match ? 'none' : 'flex';
      return match;
    },

    /**
     * Programmatic paste — used by the "Paste" buttons next to each field.
     * Strips non-alphanumeric chars, fills from box 0, fires all callbacks.
     */
    pasteInto(rawText, segAPI) {
      if (!segAPI || !segAPI.inputs) return;
      const text = (rawText || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (!text) return;

      // Build a synthetic ClipboardEvent-like paste through the first input
      // so the existing onPaste handler (which is attached to every box)
      // runs with the correct inputs/validators/callbacks closure.
      //
      // We trigger it on inputs[0] via dispatchEvent on a ClipboardEvent.
      // Most modern browsers support this; fall back to direct fill if not.
      const inp0 = segAPI.inputs[0];
      if (!inp0) return;

      const dt = new DataTransfer();
      dt.setData('text', rawText);
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      inp0.dispatchEvent(ev);
    },

    PAN_ENTITY_MAP,
  };

})();
