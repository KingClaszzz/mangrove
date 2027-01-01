#!/usr/bin/env node
// Fills the panes and the figures of index.html from the logs in ../results, so that
// nothing on the page is typed by hand from a log. Run it after a new run: node docs/make.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const bytes = (p) => readFileSync(join(root, p));
const text = (p) => bytes(p).toString('utf8').replace(/\r/g, '');
const lines = (p) => text(p).split('\n').filter((l) => l.trim() !== '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const one = (list, re, what) => {
  const hit = list.find((l) => re.test(l));
  if (!hit) throw new Error(`${what}: no line matches ${re}`);
  return hit;
};

// One line of a pane. `at` is what stands in the left column, `t` the second it appears in a replay.
const ln = (s, { at = '', t = null, kind = '' } = {}) =>
  `<span class="ln${kind.split(' ').filter(Boolean).map((k) => ' ln--' + k).join('')}"${t === null ? '' : ` data-t="${t.toFixed(2)}"`}>` +
  `<span class="at">${esc(at)}</span><span class="tx">${esc(s)}</span></span>`;
// A line of a log that begins with its clock time, as tests/saved and the proof write them.
const clocked = (l) => {
  const m = /^(\d\d:\d\d:\d\d) (.*)$/.exec(l);
  const [at, s] = m ? [m[1], m[2]] : ['', l];
  const kind = /^(FAILED|FAIL\b)/.test(s) ? 'bad' : /^PASS$/.test(s) ? 'mark' : '';
  return ln(s.replace(/\s+/g, ' ').trim(), { at, kind });
};

// A recording of script(1): the typescript and its timing file (delay, bytes). Each line gets
// the second at which its last byte was written.
function recording(typescript, timing) {
  const raw = bytes(typescript);
  const head = raw.indexOf(10) + 1;
  const first = raw.subarray(0, head).toString('utf8');
  const started = new Date(/Script started on (\S+) (\S+)/.exec(first).slice(1, 3).join('T'));
  const command = /COMMAND="([^"]*)"/.exec(first)[1].split('; ').pop();
  const out = [];
  let at = head, t = 0, line = '';
  for (const row of lines(timing)) {
    const [delay, count] = row.split(' ').map(Number);
    t += delay;
    for (const ch of raw.subarray(at, at + count).toString('utf8')) {
      if (ch === '\n') { out.push({ t, s: line.replace(/\r/g, '') }); line = ''; } else line += ch;
    }
    at += count;
  }
  return { started, command, lines: out };
}

const gen = {};

// The install: the terminal until the server restarts, then the journal of mangrove-up.service.
{
  const rec = recording('results/up/typescript', 'results/up/timing');
  const journal = lines('results/up/after.journal.txt').map((l) => {
    const m = /^(\S+) \S+ ([^\s\[:]+)(?:\[\d+\])?: (.*)$/.exec(l);
    return { t: (new Date(m[1]) - rec.started) / 1000, unit: m[2], s: m[3].trim() };
  }).filter((l) => l.unit === 'mangrove');
  const keep = [
    [/^The kernel is good, and is kept\.$/, 'mark'],
    [/^Installing virtax-install /],
    [/^virtax-node\[control\]: virtax-control\.service started$/],
    [/^virtax-install: adding worker node /],
    [/^virtax-node\[worker\]: installing virtax-host-dkms/],
    [/^joined worker /],
    [/^worker 'worker-0' is healthy and ready$/],
    [/^Virtax \S+ is up!$/, 'mark'],
  ];
  const rows = [{ t: 0, s: '$ ' + rec.command, kind: 'cmd' }];
  for (const l of rec.lines) if (!/^Getting linux-headers/.test(l.s)) rows.push({ t: l.t, s: l.s });
  const restart = rows[rows.length - 1].t;
  rows.push({ t: restart + 0.6, s: 'the server restarts; what follows is the journal of mangrove-up.service', kind: 'note' });
  for (const [re, flag] of keep) {
    const l = one(journal, { test: (j) => re.test(j.s) }, 'the install');
    rows.push({ t: l.t, s: l.s, kind: flag === 'mark' ? 'mark' : '' });
  }
  const total = rows[rows.length - 1].t;
  gen.up = rows.map((r) => ln(r.s, { at: Math.round(r.t) + ' s', t: r.t, kind: r.kind })).join('');
  // The ruler: what the install was busy with, each span from the second its line was printed.
  const from = (re) => one(journal, { test: (j) => re.test(j.s) }, 'the install').t;
  const spans = [
    [0, 'kernel'],
    [restart, 'restart'],
    [from(/^The kernel is good, and is kept\.$/), 'control'],
    [from(/^virtax-install: adding worker node /), 'worker'],
    [from(/^virtax-install: adding ingress node /), 'ingress'],
  ].map(([t, name], i, all) => ({ t, name, to: i + 1 < all.length ? all[i + 1][0] : total }));
  const narrow = (s) => (s.to - s.t) / total < 0.16;
  gen['up-ruler'] =
    `<div class="ruler" aria-hidden="true" data-total="${total.toFixed(2)}"><div class="ruler__bar">` +
    spans.map((s) => `<span class="span${narrow(s) ? ' span--narrow' : ''}" style="--from: ${(s.t / total).toFixed(4)}; --to: ${(s.to / total).toFixed(4)}">${s.name}</span>`).join('') +
    `<span class="ruler__done"></span><span class="ruler__head"></span></div><div class="ruler__ticks">` +
    spans.map((s, i) => `<span class="tick${i === 0 ? ' tick--first' : narrow(s) ? ' tick--tight' : ''}" style="--at: ${(s.t / total).toFixed(4)}">${Math.round(s.t)} s</span>`).join('') +
    `<span class="tick tick--last" style="--at: 1">${Math.round(total)} s</span></div></div>`;
  gen['n-up'] = String(Math.round(total));
}

// virtax's release proof: a few of its checks, what it skipped, and its last line.
{
  const log = lines('results/proof-0.1.27/log.txt');
  const want = [
    /ok: the machine runs x86_64/, /ok: resized to 4 processors/, /ok: a running machine, after hibernate and wake/,
    /ok: the machine from the point/, /ok: ping both ways over the plugged net/, /skipped: live moves/,
  ];
  const rows = want.map((re) => clocked(one(log, re, 'the proof')));
  rows.push(ln(one(log, /^PASS$/, 'the proof'), { kind: 'mark' }));
  gen.proof = rows.join('');
  gen['n-proof'] = String(log.filter((l) => / ok: /.test(l)).length);
  // virtax's own three figures are medians, so ours are too: the middle of the runs of the proof of 30 and
  // 31 December. The runs with 0.1.30 came after those figures were out, and count as logs only.
  const runs = ['results/proof-0.1.27/log.txt', 'results/release/proof.txt', 'results/up-31-dec/proof.txt',
    ...[1, 2, 3, 4].map((n) => `results/virtax-0.1.28/proof-${n}.txt`),
    ...[1, 2].map((n) => `results/virtax-0.1.29/proof-${n}.txt`)];
  const word = { 3: 'three', 5: 'five', 7: 'seven', 9: 'nine' }[runs.length];
  if (!word) throw new Error('the middle of ' + runs.length + ' runs has no single run in it');
  gen['n-runs'] = word;
  const later = [1, 2].map((n) => `results/virtax-0.1.30/proof-${n}.txt`);
  for (const file of later) one(lines(file), /^PASS$/, file);
  gen['n-logs'] = { 11: 'eleven' }[runs.length + later.length];
  if (!gen['n-logs']) throw new Error('no word for the number of logs');
  const figure = (name) => runs.map((file) => Number(/ (\S+)$/.exec(one(lines(file), new RegExp(`^figure: ${name} `), file))[1]))
    .sort((x, y) => x - y)[(runs.length - 1) / 2];
  gen['n-boot'] = (figure('cold_boot_ms') / 1000).toFixed(2);
  gen['n-hib'] = (figure('hibernate_ms_a_running_machine') / 1000).toFixed(2);
  gen['n-wake'] = (figure('wake_ms_a_running_machine') / 1000).toFixed(3);
}

// The restart: one row for each machine of tests/saved.
{
  const put = lines('results/restart/put.txt'), wake = lines('results/restart/wake.txt');
  const carries = { plain: 'a counter', spare: 'new processors', cs: 'a 32-bit program', tls: 'a 32-bit TLS program' };
  const gap = /restarted since put, (\d+) s ago/.exec(one(wake, /restarted since put/, 'the restart'))[1];
  gen.restart = Object.keys(carries).map((name, i) => {
    const hib = /in (\d+) ms/.exec(one(put, new RegExp(`ok: ${name} is hibernated`), name))[1];
    const woke = /in (\d+) ms/.exec(one(wake, new RegExp(`ok: ${name} wakes`), name))[1];
    const count = /\((\d+) -> (\d+)\)/.exec(one(wake, new RegExp(`ok: ${name}: the note is kept`), name));
    let after = `counter ${count[1]} to ${count[2]}`;
    const online = wake.find((l) => new RegExp(`ok: ${name}: the processors`).test(l));
    if (online) after = `processors ${/online ([\d-]+)/.exec(online)[1]} online`;
    const dots = wake.find((l) => new RegExp(`ok: ${name}: its 32-bit program runs on`).test(l));
    if (dots) { const d = /\((\d+) -> (\d+) dots\)/.exec(dots); after = `at ${d[2]} dots, from ${d[1]}`; }
    return `<tr><th scope="row">${name}<small>${carries[name]}</small></th>` +
      `<td class="num" data-label="Hibernated in">${hib} ms</td>` +
      (i === 0 ? `<td class="lanes__gap" rowspan="4"><b>The server restarts</b><small>${gap} s between the commands</small></td>` : '') +
      `<td class="num lanes__wake" data-label="Woke in"><b>${woke}</b> ms</td>` +
      `<td data-label="Afterwards">${after}</td></tr>`;
  }).join('');
}

// The soak: how often the same four machines were put away and brought back.
{
  const f = Object.fromEntries(lines('results/soak/figures').map((l) => l.replace(/^figure: /, '').split(' ')).map(([k, v]) => [k, Number(v)]));
  if (f.rounds_good !== f.rounds || f.restarts_wakes_good !== f.restarts_wakes) throw new Error('the soak has a wake that was not good: the page must not say otherwise');
  gen.soak = `Then <b>${f.rounds}</b> more hibernations and wakes, and <b>${f.restarts}</b> restarts of the server: each machine came back whole.`;
}

// The cost: one program on the server and in a machine, the middle of the runs in the log.
{
  const runs = {};
  for (const l of lines('results/cost/cost.txt')) {
    const m = /^(\w+)\s+(\d+)\s+(\d+)\s+[\d.]+$/.exec(l);
    if (m) (runs[m[1]] ??= []).push([Number(m[2]), Number(m[3])]);
  }
  const middle = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const rows = [
    ['sums_ms', 'Sums that never leave the program', 1, 'ms', 0],
    ['system_call_ns', 'A system call', 1, 'ns', 0],
    ['page_fault_ns', 'A page fault', 1000, 'µs', 1],
    ['new_process_us', 'A new process', 1, 'µs', 0],
    ['turn_between_processes_ns', 'A turn between two processes', 1000, 'µs', 1],
  ];
  gen.cost = rows.map(([key, name, per, unit, digits]) => {
    if (!runs[key]) throw new Error(`the cost: no ${key} in the log`);
    const server = middle(runs[key].map((r) => r[0])), machine = middle(runs[key].map((r) => r[1]));
    const cell = (v, label) => `<td class="num" data-label="${label}"><b>${(v / per).toFixed(digits)}</b> ${unit}</td>`;
    return `<tr><th scope="row">${name}</th>${cell(server, 'On the server')}${cell(machine, 'In a machine')}` +
      `<td class="num" data-label="Times"><b>${(machine / server).toFixed(1)}</b></td></tr>`;
  }).join('');
}

// The seventh fault: tests/forks on the modules without host patch 6, and with it.
{
  const starts = (file) => lines(file).map((l) => /^start (\d): +(\d+) us a process, +(\d+) writes emulated for each/.exec(l)).filter(Boolean)
    .map((m) => ln(`${m[2]} us, ${m[3]} writes emulated`, { at: 'start ' + m[1], kind: Number(m[3]) > 100 ? 'bad' : '' }));
  const before = starts('results/cost/new-process/before.txt'), after = starts('results/cost/new-process/after.txt');
  if (before.length !== 8 || after.length !== 8) throw new Error('the forks: not eight starts in each log');
  gen.forks = [ln('without host patch 6', { kind: 'note' }), ...before, ln('with it', { kind: 'note' }), ...after].join('');
}

// The trial that fails: how long until the server was on its own kernel again.
gen['n-back'] = /(\d+) s after the command/.exec(one(lines('results/fallback/kvm.txt'), /s after the command/, 'the fallback'))[1];

// The faults: what the same test printed on modules built without one patch.
{
  // virtax says the same again for each try; the first is enough here, and the log has the rest.
  const once = (l) => l.replace(/; it is started again at .*$/, ' …');
  const pick = (file, res) => { const all = lines(file); return res.map((re) => clocked(once(one(all, re, file)))).join(''); };
  gen['fault-1'] = pick('results/faults/no1/wake.txt', [/restarted since put/, /FAILED: plain does not wake/, /FAILED: spare does not wake/, /^\S+ FAIL \(/]);
  gen['fault-2'] = lines('results/faults/no2/watch.txt').map((l) => {
    const m = /^(t\+\d+s) (uptime \d+s) (.*)$/.exec(l);
    return ln(`${m[2]}  ${m[3]}`, { at: m[1].slice(2) });
  }).join('');
  gen['fault-3'] = pick('results/faults/no3/wake.txt', [/ok: cs wakes/, /ok: cs: the note is kept/, /FAILED: cs: its 32-bit program/, /FAILED: tls: its 32-bit program/, /^\S+ FAIL \(/]);
  const trace = lines('results/faults/no4/trace.txt').filter((l) => !l.startsWith('#'));
  gen['fault-4'] = [
    ...trace.filter((l) => /kvm_emulate_insn/.test(l)).slice(0, 4).map((l) => ln(l.trim().replace(/\s+/g, ' '), { kind: 'bare' })),
    ln(one(trace, /^accesses emulated/, 'the trace'), { kind: 'bad bare' }),
    ln(one(trace, /^dots written/, 'the trace'), { kind: 'bare' }),
  ].join('');
  gen['fault-5'] = pick('results/faults/no5/wake.txt', [/ok: plain wakes/, /FAILED: spare does not wake/, /ok: cs wakes/, /ok: tls wakes/, /^\S+ FAIL \(/]);
  const patch = text('guest/patches/0002-x86-boot-compressed-Map-the-whole-buffer-for-a-PVM-guest.patch').split('\n');
  const added = patch.filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1).replace(/\t/g, '    '));
  gen['fault-6'] = added.map((l) => ln(l, { kind: 'bare' })).join('');
}

// The close: getting Mangrove, then its three commands and what each printed here. The key beside the pane
// copies the lines that begin with "$".
{
  const up = lines('results/up/up.txt');
  const journal = lines('results/up/after.journal.txt').map((l) => /^\S+ \S+ [^:]+: (.*)$/.exec(l)[1]);
  const from = journal.findIndex((l) => /^This server runs Mangrove's kernel/.test(l));
  if (from < 0) throw new Error('the close: no status in the journal');
  gen.session = [
    ln('$ git clone https://github.com/KingClaszzz/mangrove && cd mangrove', { kind: 'cmd bare' }),
    ln('$ ./mangrove check', { kind: 'cmd bare' }),
    ln(one(up, /^This server has no KVM/, 'the close'), { kind: 'bare' }),
    ln('$ sudo ./mangrove up', { kind: 'cmd bare' }),
    ln(one(up, /^The server restarts now/, 'the close'), { kind: 'bare' }),
    ln('$ sudo mangrove status', { kind: 'cmd bare' }),
    ...journal.slice(from, from + 4).map((l) => ln(l.replace(/\s+$/, ''), { kind: 'bare' })),
  ].join('');
}

const page = join(here, 'index.html');
let html = readFileSync(page, 'utf8');
for (const [name, body] of Object.entries(gen)) {
  // One figure may stand in more than one place.
  const re = new RegExp(`(<!--gen:${name}-->)[\\s\\S]*?(<!--/gen:${name}-->)`, 'g');
  if (!html.match(re)) throw new Error(`index.html has no place for ${name}`);
  html = html.replace(re, (_, a, b) => a + body + b);
}
const left = html.match(/<!--gen:[\w-]+--><!--\/gen:[\w-]+-->/g);
if (left) throw new Error(`not filled: ${left.join(' ')}`);
writeFileSync(page, html);
console.log(Object.entries(gen).filter(([k]) => k.startsWith('n-')).map(([k, v]) => `${k.slice(2)} ${v}`).join(', '));
