"""Reusable sampler and mixer for the Dice Table opening theme."""
import argparse, math
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
import soxr
from fetch import load

FS = 44100
TAKES = defaultdict(list)
ROOTS = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
CHORDS = {
    'maj9': (0, 4, 7, 11, 14), 'maj7': (0, 4, 7, 11, 12), 'm7': (0, 3, 7, 10, 12),
    'm9': (0, 3, 7, 10, 14), 'add9': (0, 4, 7, 12, 14), '7': (0, 4, 7, 10, 12),
    '13': (0, 4, 7, 10, 21), 'm': (0, 3, 7, 12, 15), '': (0, 4, 7, 12, 16),
}
PAN = dict(piano=-.23, harp=.24, marimba=-.17, flute=.11, horn=-.19, cello=.18,
           bow=.13, frame=-.11, snare=.04, rim=-.10, maraca=.40, ride=-.31, bell=.25, swell=.16)
SUSTAIN = ('flute', 'horn', 'cello', 'bow')
SHORT = ('frame', 'snare', 'rim', 'maraca', 'ride', 'bell', 'swell')
REL = dict(piano=.30, harp=.37, marimba=.19, flute=.13, horn=.17, cello=.18, bow=.20,
           frame=.19, snare=.14, rim=.11, maraca=.13, ride=.46, bell=.65, swell=.55)

def rng(seed):
    return np.random.default_rng(seed)

@lru_cache(maxsize=256)
def filt(high=None, low=None):
    spec, kind = ([high, low], 'bandpass') if high and low else (high, 'highpass') if high else (low, 'lowpass')
    return signal.butter(2, spec, kind, output='sos', fs=FS)

def eq(x, high=None, low=None):
    return signal.sosfilt(filt(high, low), x, axis=0).astype('float32')

def chord(name):
    key, _, bass = name.partition('/')
    n = 2 if key[1:2] in ('b', '#') else 1
    def pitch(k):
        return ROOTS[k[0]] + (k[1:2] == '#') - (k[1:2] == 'b')
    root = pitch(key[:n])
    lower = pitch(bass) if bass else root
    tones = CHORDS[key[n:]]
    return (36 + lower, [48 + root + i for i in tones])

@lru_cache(maxsize=120)
def take(path, semitones, desk):
    x, rate = sf.read(path, dtype='float32', always_2d=True)
    assert rate == FS and x.shape[1] == 2
    x = eq(x[:FS*5], 66 if desk in SUSTAIN else 45, 8700 if desk == 'horn' else None)
    if semitones:
        x = soxr.resample(x, FS, FS * 2**(-semitones/12), quality='HQ')
    block = 147
    v = np.mean(x[:len(x)//block*block].reshape(-1, block, 2)**2, axis=(1,2))
    peak = np.sqrt(np.max(np.convolve(v, np.ones(15)/15, 'same')))
    k = int(np.argmax(v > (peak * (.48 if desk in SUSTAIN else .17))**2))*block
    early = min(k, int(FS*(.16 if desk in SUSTAIN else .023)))
    x = x[k-early:].copy()
    x /= max(peak, np.max(abs(x))/9., 1e-5)
    fade = min(len(x), int(FS*(.014 if desk in SUSTAIN else .0013)))
    x[:fade] *= np.sin(np.linspace(0,np.pi/2,fade))[:,None]**2
    return x, early

def spatial(x, pan, width=.43):
    if x.ndim == 1:
        return np.stack((x*math.sqrt(1-pan), x*math.sqrt(1+pan)), axis=1)
    mid = x.mean(axis=1)
    side = (x[:,0]-x[:,1])*width*.5
    return np.stack((mid*math.sqrt(1-pan)+side, mid*math.sqrt(1+pan)-side), axis=1)

@lru_cache(maxsize=256)
def electronic(key, length_ms, role, variation=0):
    t = np.arange(round(length_ms / 1000 * FS),dtype=np.float32)/FS
    f = 440 * 2**((key-69)/12)
    tau = 2*np.pi
    noise = rng(660+variation)
    if role == 'kick':
        phase=tau*(47*t+116*.026*(1-np.exp(-t/.026))+25*.115*(1-np.exp(-t/.115)))
        x = np.tanh((np.sin(phase)+.23*np.sin(phase*1.98))*1.36)*np.exp(-t/.134)
        x += .088*eq(noise.normal(size=len(t)),2000,5300)*np.exp(-t/.015)
    elif role == 'snap':
        x = .5*eq(noise.normal(size=len(t)),800,4200)*np.exp(-t/.054)
        x += np.sin(tau*(178*t+43*.018*(1-np.exp(-t/.018))))*.26*np.exp(-t/.033)
    elif role == 'bass':
        c=tau*f*t + .04*np.sin(tau*2.7*t)
        x=.8*np.sin(c)+.36*np.sin(c*2.0)+(.27*np.sin(c*3.0)+.16*np.sin(c*4.0))*np.exp(-t/.45)
        x=eq(np.tanh(x*1.08),40,1300)
    elif role == 'lead':
        c=tau*f*t + .85*(1-np.cos(tau*5.7*t))*(1-np.exp(-t/.26))
        x = (.60*np.sin(c+(1.15*np.exp(-t/.24)+.17)*np.sin(c*2.009))+.25*np.sin(c*.998)+.10*np.sin(3*c))*np.exp(-t/1.1)
    elif role == 'glass':
        c=tau*f*t
        x=(.53*np.sin(c+2.6*np.exp(-t/.15)*np.sin(c*2.731))+.21*np.sin(c*1.501)+.13*np.sin(c*4))*np.exp(-t/.54)
    else:
        c=tau*f*t
        x=.35*np.sin(c+ .58*(1-np.cos(tau*.7*t+variation)))+.26*np.sin(c*1.004)+.19*np.sin(c*.997)+.14*np.sin(c*2.001)*np.sin(tau*.29*t+variation)
        x=eq(x,120,3400)
    a = min(len(t)//3, int((.22 if role == 'pad' else .023 if role == 'lead' else .004) * FS))
    r = min(len(t)//2, int((.37 if role == 'pad' else .16 if role in ('lead','glass') else .046) * FS))
    x[:a] *= np.sin(np.linspace(0,np.pi/2,a))**2
    x[-r:] *= np.cos(np.linspace(0,np.pi/2,r))**2
    return x.astype('float32')

class Mix:
    def __init__(self, bars, bpm, seed):
        self.bars, self.beat, self.seed = bars, 60/bpm, seed
        self.x = np.zeros((round(bars*4*self.beat*FS),2),'f')
        self.gen = rng(seed)
        self.counts = defaultdict(int)
        self.at = 0

    def write(self, beat, x, gain, ahead=0):
        k = (round((self.at*4+beat)*self.beat*FS)-ahead) % len(self.x)
        first = min(len(x), len(self.x)-k)
        self.x[k:k+first] += x[:first]*gain
        remain = min(len(x)-first, len(self.x))
        if remain:
            self.x[:remain] += x[first:first+remain]*gain

    def play(self, desk, at, key, beats, gain, pan=0):
        g = self.gen
        bank = desk
        if desk in ('horn','flute') and beats*self.beat < .36:
            bank += 'S'
        near = min(TAKES[bank],key=lambda row: abs(row[0]-key))[0] if desk not in SHORT else None
        options = [row for row in TAKES[bank] if near is None or near == row[0]]
        serial = self.counts[desk]
        self.counts[desk] += 1
        root, path = options[serial%len(options)]
        x, early = take(path, 0 if near is None else key-root, desk)
        release = REL[desk]
        if bank.endswith('S'):
            beats = max(beats,.40)
        size = min(len(x), early+int((beats*self.beat+release)*FS))
        x = spatial(x[:size], float(np.clip(PAN[desk]+pan+g.uniform(-.026,.026),-.62,.62)), .29)
        fade = min(size//2, int(release*FS))
        x[-fade:] *= np.cos(np.linspace(0,np.pi/2,fade))[:,None]**2
        if desk in SUSTAIN:
            x *= np.interp(np.linspace(0,1,size),[0,.62,1],[.80,1.08,.88])[:,None]
        self.write(at+g.uniform(-.014,.014),x,gain*g.uniform(.89,1.06),early)

    def e(self, role, at, key, beats, gain, pan=0):
        variation = int(self.gen.integers(0,4))
        sustain = {'pad':.38, 'kick':.19, 'snap':.15, 'lead':.12, 'glass':.20, 'bass':.05}[role]
        x = electronic(key, round((beats*self.beat+sustain)*500)*2, role, variation)
        if role in ('pad','bass'):
            # sidechain movement is baked into the render, not CPU work on TV.
            phase = (at + np.arange(len(x))/FS/self.beat) % (1 if role=='pad' else 2)
            x = x*(.72+.28*(1-np.exp(-phase/.18)))
        self.write(at, spatial(x,pan),gain)

    def line(self, desk, words, g, offset=0, synth=False):
        at = 0
        for word in words.split():
            note, _, value = word.partition(':')
            dur = float(value or '1')/2
            if note != '-':
                if synth:
                    self.e(desk, at, int(note)+offset, dur*.88, g)
                else:
                    self.play(desk, at, int(note)+offset, dur*.90, g)
            at += dur
        assert at <= 4

    def space(self, tail=.75, strength=1):
        """Short plate's return wraps the loop instead of chopping at the splice."""
        g = rng(self.seed+7)
        t = np.arange(int(tail*FS)) / FS
        sends = eq(self.x, 170, 4900)
        dry = self.x
        wet = np.zeros_like(dry)
        for out in range(2):
            for src in range(2):
                k = eq(g.normal(size=len(t)),220,5300)*np.exp(-7*t/tail)
                k *= np.clip((t-.028)/.040,0,1)
                k *= (.14 if out==src else .073) / np.linalg.norm(k)
                for ms, gain in ((16,.041),(24,.039),(37,.031),(61,.022)):
                    k[round((ms+(src^out)*3)*FS*.001)] += strength*gain
                y = signal.oaconvolve(sends[:,src], k.astype('f'))
                wet[:,out] += y[:len(dry)]
                wet[:len(k)-1,out] += y[len(dry):]
        self.x += wet*strength
