/**
 * Frostglass foley. Offline, deterministic, no reference-media input.
 * Run with "node art/foley.mjs" to regenerate both TV and mobile banks,
 * or "node art/foley.mjs --check" to verify them without writing.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const check = process.argv.includes('--check')
const rate = 22050
const bits = 16
const tau = 2 * Math.PI
const bank = []
const len = s => Math.round(rate * s)
const clip = d => new Float64Array(len(d))
let state = 0x7d68f75b
const rand = () => {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return (state >>> 0) / 4294967296
}

// Strike a damped mode with an exponentially relaxing pitch excursion.
// Accumulate phase per sample so that even long tails end smoothly.
function ring(buf, start, hz, volume, decay, sweep = 0, ramp = .00045) {
  let phase = 0
  const at = len(start), end = Math.min(buf.length, at + len(decay * 9))
  const step = tau * hz / rate
  for (let i = at; i < end; i++) {
    const t = (i - at) / rate
    phase += step * (1 + sweep * Math.exp(-t / .011))
    buf[i] += volume * Math.min(1, t / ramp) * Math.exp(-t / decay) * Math.sin(phase)
  }
}

// Transient filter-bank: short resin ticks, longer low felt contact and air.
function noise(buf, start, volume, high, low, decay, rise = .00013) {
  const at = len(start), end = Math.min(buf.length, at + len(decay * 8))
  const slow = 1 - Math.exp(-tau * low / rate), fast = 1 - Math.exp(-tau * high / rate)
  let a = 0, b = 0
  for (let i = at; i < end; i++) {
    const t = (i - at) / rate, n = rand() * 2 - 1
    a += fast * (n - a)
    b += slow * (n - b)
    buf[i] += (a - b) * volume * Math.min(1, t / rise) * Math.exp(-t / decay)
  }
}

function die(buf, at, volume, cup = false) {
  const pitch = .87 + rand() * .28
  const hit = (freq, depth, decay) => ring(buf, at, freq * pitch, volume * depth, decay, .052)
  hit(cup ? 785 : 393, cup ? .21 : .41, .012)
  hit(cup ? 1210 : 836, .6, .0078)
  hit(1538, .37, .007)
  hit(2810, .35, .005)
  hit(4455, .47, .0045)
  hit(6390, .29, .003)
  noise(buf, at, volume * 1.65, 9450, 1800, .0034)
  noise(buf, at + .0007, volume * .6, 2150, 240, .0088)
}

function strike(buf, at, volume, tune = 1) {
  noise(buf, at, volume, 7400, 1320, .0037)
  for (const [freq, power, decay] of [[191, .58, .022], [412, .69, .027], [1050, .43, .021], [2254, .31, .011], [4701, .14, .006]]) {
    ring(buf, at, freq * tune, power * volume, decay, .062)
  }
}

function bell(buf, at, hz, volume, decay) {
  ring(buf, at, hz, volume, decay, -.012, .002)
  ring(buf, at + .0005, hz * 2.003, volume * .32, decay * .58, .018)
  ring(buf, at, hz * 3.018, volume * .13, decay * .42, .009)
  ring(buf, at + .0013, hz * 4.187, volume * .12, decay * .31)
  noise(buf, at, volume * .26, 5800, 1000, .004)
}

function write(relative, data) {
  const file = join(root, relative)
  if (check) {
    if (!readFileSync(file).equals(data)) throw Error('Stale ' + relative)
  } else writeFileSync(file, data)
}

function cue(name, seconds, db, compose) {
  // Seed the timbre per name. Adding an unrelated cue never changes another one.
  state = Array.from(name).reduce((s, c) => Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
  const mix = clip(seconds)
  compose(mix)
  const dry = mix.slice()
  // Early room reflections; no accumulating feedback or post-roll music.
  for (const [delay, gain] of [[.011, .093], [.018, -.047], [.025, .062], [.039, .035]]) {
    const offset = len(delay)
    for (let i = offset; i < mix.length; i++) mix[i] += gain * dry[i - offset]
  }
  let previous = 0, hp = 0, peak = 0
  for (let i = 0; i < mix.length; i++) {
    hp = .979 * hp + mix[i] - previous
    previous = mix[i]
    mix[i] = Math.tanh(hp * .92) * Math.min(1, i / 5, (mix.length - i - 1) / len(.018))
    peak = Math.max(peak, Math.abs(mix[i]))
  }
  if (!(peak > 0) || !Number.isFinite(peak)) throw Error('Invalid waveform ' + name)
  const gain = Math.pow(10, db / 20) / peak
  const wav = Buffer.alloc(44 + mix.length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(bits, 34)
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40)
  let energy = 0
  for (let i = 0; i < mix.length; i++) {
    const v = mix[i] * gain
    wav.writeInt16LE(Math.round(v * 32767), 44 + 2 * i)
    energy += v * v
  }
  write('public/assets/sfx/' + name + '.wav', wav)
  bank.push(`  ${name}: '${wav.toString('base64')}',`)
  console.log(name, Math.round(seconds * 1000), 'ms ·', db, 'dB peak ·', (10 * Math.log10(energy / mix.length)).toFixed(1), 'dB RMS')
}

if (!check) mkdirSync(join(root, 'public/assets/sfx'), { recursive: true })
cue('cup_pick', .134, -8, s => {
  noise(s, .001, 1.45, 2175, 335, .024, .012)
  strike(s, .009, .56)
  die(s, .028, .41, true)
  die(s, .043, .32, true)
  die(s, .059, .19, true)
})
cue('cup_rattle', .204, -7, s => {
  noise(s, .002, .58, 2400, 386, .042, .01)
  noise(s, .092, .57, 3005, 540, .032, .01)
  for (const [at, vol] of [[.003,.43],[.009,.72],[.022,.59],[.032,.75],[.043,.31],[.068,.17],[.089,.26],[.112,.44],[.121,.7],[.134,.58],[.146,.52],[.161,.32],[.175,.14]]) {
    die(s, at, vol, true)
  }
  ring(s, .011, 201, .23, .019, -.14)
  ring(s, .109, 217, .21, .021, .1)
})
cue('dice_throw', .205, -6.5, s => {
  noise(s, .001, 1.34, 1288, 291, .05, .021)
  noise(s, .012, .63, 5244, 1157, .031, .025)
  for (const [at,vol] of [[.003,.21],[.012,.42],[.024,.28],[.043,.53],[.054,.72],[.069,.53],[.094,.24]]) {
    die(s, at, vol, true)
  }
  strike(s, .036, .58, .86)
})
cue('dice_impact', .375, -4.8, s => {
  strike(s, .002, .93, .93)
  noise(s, .001, .73, 1285, 123, .021)
  for (const [at,vol] of [[.003,.94],[.019,.42],[.028,.77],[.035,.63],[.061,.81],[.079,.36],[.111,.56],[.136,.47],[.157,.32],[.196,.35],[.233,.27],[.298,.2]]) {
    die(s, at, vol)
  }
})
cue('dice_settle', .211, -8.7, s => {
  for (const [at,vol] of [[.003,.62],[.035,.33],[.069,.28],[.104,.41],[.129,.18],[.146,.11]]) die(s, at, vol)
  noise(s, .008, .35, 930, 110, .049)
})
cue('hold', .117, -8.5, s => {
  die(s, .002, .61)
  die(s, .026, .3)
  bell(s, .014, 1046.5, .34, .018)
})
cue('release', .126, -9.5, s => {
  die(s, .003, .42)
  bell(s, .004, 783.99, .28, .023)
  die(s, .023, .26)
})
cue('select', .103, -10.5, s => {
  die(s, .002, .28, true)
  bell(s, .008, 1318.51, .28, .016)
})
cue('score', .363, -8, s => {
  strike(s, .002, .52, 1.45)
  bell(s, .007, 659.26, .67, .06)
  bell(s, .081, 987.77, .77, .067)
})
cue('yahtzee', .944, -6.5, s => {
  for (const [i,hz] of [392,493.88,587.33,783.99,987.77,1174.66,1567.98].entries()) {
    bell(s, .005+i*.067, hz, .58, .095)
    bell(s, .009+i*.067, hz/2, .34, .091)
  }
  bell(s, .41, 783.99, .59, .119)
  strike(s, .402, .23)
})
cue('bonus', .602, -7.5, s => {
  for (const [i,hz] of [587.33,739.99,880,1174.66].entries()) bell(s, .004+i*.073, hz, .58, .076)
})
// B-flat like the finale's music: a phone may ring beside the TV's jingle.
cue('fanfare', 1.262, -7.0, s => {
  for (const [at,n] of [[.004,466.16],[.115,587.33],[.216,698.46],[.331,932.33],[.50,783.99],[.69,932.33]]) {
    bell(s, at, n, .66, .111)
    bell(s, at+.01, n*1.5, .39, .105)
    bell(s, at+.002, n*.5, .5, .149)
    strike(s, at+.003, .13)
  }
  bell(s, .708, 1864.66, .45, .137)
})
// A pencil ticks one printed row: two dry grains of graphite, the sheet under them.
cue('tally', .074, -15, s => {
  noise(s, .001, .95, 7600, 2300, .0052, .0011)
  noise(s, .013, .60, 5600, 1500, .0075, .0035)
  ring(s, .001, 497, .10, .007)
})
// Rubber on the ledger: handle, desk, and the short peel back from the paper.
cue('stamp', .238, -8.5, s => {
  noise(s, .002, .85, 1750, 170, .0125, .0006)
  ring(s, .002, 121, 1.05, .034, .46)
  ring(s, .002, 238, .52, .021, .20)
  ring(s, .003, 846, .17, .008, .05)
  noise(s, .003, .34, 4300, 950, .0046)
  noise(s, .097, .21, 5400, 1800, .0125, .006)
})
// A ribbon unrolls: four rising steps, then a shimmer that fades over the top one.
cue('record', .994, -8, s => {
  for (const [i,hz] of [466.16,587.33,698.46,932.33].entries()) bell(s, .004+i*.058, hz, .50+i*.05, .085)
  bell(s, .236, 466.16, .36, .15)
  for (let i = 0; i < 8; i++) bell(s, .236+i*.053, i % 2 ? 1396.91 : 1174.66, .44*.85**i, .068)
  bell(s, .661, 1864.66, .30, .105)
})
cue('reject', .183, -12, s => {
  strike(s, .002, .55, .8)
  ring(s, .004, 296, .24, .025, .065)
  ring(s, .058, 222, .23, .026, .081)
})
write('public/controller-src/audio-bank.ts', Buffer.from('// Generated by art/foley.mjs. Self-contained PCM WAVs identical to the TV samples.\nexport const soundBank = {\n' + bank.join('\n') + '\n} as const\n'))
