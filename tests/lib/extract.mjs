// Extract a method's source from a file by its name, and prove the extraction
// happened. Run this file directly to test the extractor itself.
//   node tests/lib/extract.mjs
//
// Several gates read js/main.js as text rather than importing it, because they
// want to execute one method without booting the WebGL menu. They used to find
// that method with indexOf on a hand-written anchor:
//
//   const at = main.indexOf('shadowMove()'), to = main.indexOf('// Reset the portrait lens', at);
//
// Measured against a real checkout, that fails in two different ways, and only
// one of them is safe:
//
//   rename  input(dt)  -> inputRenamed   fails loudly, AssertionError   (safe)
//   reindent input(dt) two spaces to six PASSES SILENTLY on a wrong slice (unsafe)
//   rename  shadowMove() definition only PASSES SILENTLY                (unsafe)
//   reword  the portrait comment         fails loudly                   (safe)
//   rename  store = { get(k, d)         fails loudly                   (safe)
//
// Both silent passes were real. indexOf('  input(dt) {') still matches inside
// '      input(dt) {', so a reindent moved the slice without breaking the match,
// and indexOf('shadowMove()') matched the call site on line 327 rather than the
// definition on line 351, so the assertions never checked the method at all. A
// gate that passes while examining the wrong text is worse than one that fails,
// because it reports success for work it did not do.
//
// So the rules here are: match a definition only, never a call, by requiring the
// parameter list to be followed by an opening brace at the start of its own line;
// accept any indentation, so reindenting cannot change what is extracted; locate
// the closing brace by counting braces rather than by searching for a string; and
// throw, naming the reason, when the definition is absent or ambiguous.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Walk forward from the index of an opening brace and return the index of the
// brace that closes it, ignoring braces inside strings, template literals and
// comments. Returns -1 if the source ends first.
export function matchBrace(src, open) {
  let depth = 0, q = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i], d = src[i + 1];
    if (q) {
      if (c === '\\') { i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

// Find a method definition by name. `header` is the whole 'name(args) {' line,
// `body` is what sits between the braces, `source` is header + body + close brace,
// which is what you want if you are going to build a function out of it.
export function method(src, name, where = 'the source') {
  // Modifiers are part of the definition: js/main.js declares `async load(id, menu)`
  // on line 110, and a pattern anchored at the name alone misses it entirely. The
  // first version of this extractor did exactly that, which its own test caught.
  const re = new RegExp('^([ \\t]*)((?:async\\s+|static\\s+|get\\s+|set\\s+)*)' + escape(name) + '\\s*\\(([^)]*)\\)\\s*\\{', 'gm');
  const hits = [...src.matchAll(re)];
  assert.ok(hits.length, 'no definition of ' + name + ' in ' + where + ' -- it was renamed or removed, so this gate would otherwise have examined the wrong text and passed');
  assert.equal(hits.length, 1, 'the definition of ' + name + ' is ambiguous in ' + where + ': ' + hits.length + ' lines define it');
  const [m] = hits, open = m.index + m[0].length - 1, close = matchBrace(src, open);
  assert.ok(close > open, 'the braces of ' + name + ' in ' + where + ' do not balance');
  const body = src.slice(open + 1, close);
  assert.ok(body.trim().length, 'the definition of ' + name + ' in ' + where + ' has an empty body, so there is nothing to check');
  return {header: m[0].trim(), args: m[3].trim(), modifiers: m[2].trim(), body, source: src.slice(m.index + m[1].length, close + 1), start: m.index, end: close + 1};
}

// Find the one line containing `needle`, and say so plainly if it moved or
// multiplied. Used for statements rather than methods.
export function lineWith(src, needle, where = 'the source') {
  const hits = src.split('\n').filter(l => l.includes(needle));
  assert.equal(hits.length, 1, 'expected exactly one line containing ' + JSON.stringify(needle) + ' in ' + where + ', found ' + hits.length);
  return hits[0];
}

// --- the extractor's own tests ---------------------------------------------
// Only when run directly, so importing this module from a gate stays cheap.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const sample = [
    'class Game {',
    '  shadowMove() {',
    '    this.shadowDirty = false;',
    '    const s = "a } brace in a string";',
    '    if (x) { this.move(); }',
    '    // a } brace in a comment',
    '    /* and } another */',
    '    return this.count;',
    '  }',
    '  async load(id, menu) {',
    '    return await this.boot(id, menu);',
    '  }',
    '  other() { return 1; }',
    '}',
  ].join('\n');

  const m = method(sample, 'shadowMove', 'the sample');
  assert.equal(m.args, '', 'argument list should be empty here');
  assert.ok(m.body.includes('this.shadowDirty = false'), 'the body should contain its first statement');
  assert.ok(m.body.includes('return this.count'), 'the body should contain its last statement');
  assert.ok(!m.body.includes('other()'), 'the body must stop at its own closing brace, not run into the next method');
  assert.ok(m.source.startsWith('shadowMove() {'), 'source should start at the header');
  assert.ok(m.source.endsWith('}'), 'source should end at the closing brace');

  // Any indentation extracts the same body. This is the case that used to pass
  // silently while slicing the wrong text.
  const flat = sample.replace(/^  /gm, '').replace(/^    /gm, '  ');
  assert.equal(method(flat, 'shadowMove', 'the reindented sample').body.replace(/\s+/g, ' ').trim(),
    m.body.replace(/\s+/g, ' ').trim(), 'reindenting must not change what is extracted');
  const deep = sample.replace(/^  shadowMove/m, '        shadowMove').replace(/^  \}$/m, '        }');
  assert.ok(method(deep, 'shadowMove', 'the deeply indented sample').body.includes('this.shadowDirty = false'), 'six spaces of indent must still be found');

  // A call is not a definition. This is the case that used to match line 327.
  assert.throws(() => method(sample, 'move', 'the sample'), /no definition of move/, 'a call inside the body must not be mistaken for a definition');
  assert.throws(() => method(sample, 'nope', 'the sample'), /no definition of nope/, 'an absent method must throw rather than return an empty slice');
  assert.throws(() => method(sample + '\n  shadowMove() { }', 'shadowMove', 'the sample'), /ambiguous/, 'two definitions must be reported, not guessed between');

  // Modifiers are part of a definition. Missing this is how the first version
  // failed on js/main.js, where load is declared `async load(id, menu)`.
  const loaded = method(sample, 'load', 'the sample');
  assert.equal(loaded.modifiers, 'async', 'the async modifier must be reported');
  assert.equal(loaded.args, 'id, menu', 'the argument list must survive the modifier');
  assert.ok(loaded.body.includes('await this.boot'), 'an async body must be extracted like any other');
  assert.ok(loaded.source.startsWith('async load(id, menu) {'), 'the source must include the modifier');
  const plain = ['class X {', '  load(id) {', '    return id;', '  }', '}'].join('\n');
  assert.equal(method(plain, 'load', 'the plain sample').modifiers, '', 'a plain method has no modifiers');
  assert.ok(method(plain, 'load', 'the plain sample').body.includes('return id'), 'a plain body is extracted too');

  // A definition must begin its own line. That is what separates a definition
  // from a call, and it is deliberate -- but it means a minified single-line class
  // is not found, and must fail loudly rather than silently matching nothing.
  assert.throws(() => method('class X { load(id) { return id; } }', 'load', 'a minified line'), /no definition of load/, 'a definition that does not start its own line is reported, not guessed at');

  // lineWith
  assert.equal(lineWith(sample, 'this.count', 'the sample').trim(), 'return this.count;');
  assert.throws(() => lineWith(sample, 'absent needle', 'the sample'), /found 0/, 'a missing line must throw');
  assert.throws(() => lineWith(sample, 'this.', 'the sample'), /found \d+/, 'a needle matching several lines must throw rather than pick one');

  // The real file, if this is run from a checkout: the anchors the gates rely on
  // must each resolve to exactly one definition.
  try {
    const main = readFileSync(new URL('../../js/main.js', import.meta.url), 'utf8');
    for (const name of ['input', 'shadowMove', 'hud', 'load']) {
      const found = method(main, name, 'js/main.js');
      assert.ok(found.body.length > 20, 'js/main.js: ' + name + ' extracted a suspiciously short body (' + found.body.length + ' chars)');
    }
    // the call site must not be what a name resolves to
    assert.ok(method(main, 'shadowMove', 'js/main.js').header.startsWith('shadowMove()'), 'shadowMove must resolve to its definition, not to the this.shadowMove() call');
    console.log('js/main.js   input, shadowMove, hud and load each resolve to exactly one definition');
  } catch (e) {
    if (e.code === 'ENOENT') console.log('js/main.js   not present, skipped the real-file check');
    else throw e;
  }

  console.log('PASS method extraction: definitions only, indentation-proof, brace-counted, and loud when absent or ambiguous');
}
