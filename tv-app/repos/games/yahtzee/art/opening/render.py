"""Original GameCenter opening themes. Render offline using the pinned CC0 VSCO CE subset."""
import argparse
from pathlib import Path
import sys
import subprocess
import numpy as np
from mixer import Mix, TAKES, FS, chord, eq, load

# Title, pulse, orchestration, opening harmony, development harmony, four authored bars.
# Motifs are in MIDI/eighths. No music from gameplay is part of these mixes.
PROGRAM={
 'yahtzee':('Kostky na zeleném plátně',99,'piano','marimba','dice','Cmaj9 E7 Am9 Dm9','Fmaj9 Em7 Dm9 G13',
     '76:2 - 79 72:2 74 76','71 68:2 71 74:2 76:2','72:2 76 79:2 83 81:2','77 74 69:3 -:3'),
}

PATTERNS={
 'walk':(.0,1.0,2.0,3.0),'swing':(.0,.68,1.72,2.67,3.58),
 'horizon':(.08,1.55,2.76),'stage':(.42,2.35),
 'clock':(.0,.75,1.30,2.0,2.72,3.24),'sketch':(.27,1.38,2.60),
 'wood':(.05,.81,1.63,2.1,3.14),'pulse':(.32,1.31,2.31,3.31),
 'rail':(.30,1.0,1.60,2.29,3.15),'trot':(.0,.72,1.25,2.0,2.72,3.25),
 'dice':(.21,1.14,1.65,2.4,3.65),'tape':(.0,.83,1.73,2.32,3.20)
}

def motif(m,desk,phrase,anchor,g, octave=0, invert=False):
    at=0.
    for token in phrase.split():
        note,_,val=token.partition(':'); beats=int(val or 1)/2.
        if note!='-':
            delta=int(note)-anchor
            n=anchor+octave+(-delta if invert else delta)
            if desk in ('glass','lead'):
                m.e(desk,at,n,.84*beats,g,.09)
            else:
                m.play(desk,at,n,.87*beats,g)
        at+=beats
    assert at<=4.,phrase

def render(slug, dest):
    title,bpm,lead,reply,feel,A,B,*lines=PROGRAM[slug]
    m=Mix(32,bpm,99201+sum(ord(x)*i for i,x in enumerate(slug,1)))
    A=A.split(); B=B.split()
    rhythm=PATTERNS[feel]
    for i in range(32):
        m.at=i
        section,j=divmod(i,8)
        pair=j%4
        low,tones=chord((B if section==2 else A)[pair])
        if feel in {'tape','pulse'}:
            m.e('bass',0,low,1.55,.16)
            if j%2==0:
                m.e('bass',2.50,low+12,.57,.11)
                m.e('kick',0,36,.40,.115)
            for k,n in enumerate(tones[1:4]):
                m.e('pad',.07+k*.08,n,3.72,.049,(-.23,.20,.12)[k])
        else:
            m.play('cello',0,low+12,1.90 if feel in {'stage','horizon','sketch'} else 1.0,.13)
            if j%4!=3:
                m.play('cello',2.55 if feel=='swing' else 2.0,low+(19 if j%2==1 else 12),.83,.078)
        for k,pos in enumerate(rhythm):
            if (section==2 and k%2==1) or (j==7 and k>=len(rhythm)-2): continue
            instrument='piano' if reply in {'bow','horn'} and k%2==0 else reply
            n=tones[(k+pair)%len(tones)]+(12 if k%3==2 else 0)
            m.play(instrument,pos,n,.55 if instrument in {'piano','marimba','harp'} else .90,.083 if k%2 else .104)
        if section==2:
            if j in (0,1,3,4,5,6):
                m.play('bow' if lead!='bow' else 'flute',.12,tones[1]+12,3,.105)
                m.play('harp',2.66,tones[-1]+12,.92,.113)
            elif j==2:
                m.play('flute',.1,tones[-1]+12,2.15,.121)
        elif section==1 and j in (1,4,6):
            m.play(reply,.15,tones[2]+12,1.30,.158)
            m.play(reply,2.37,tones[-1]+12,1.12,.131)
        elif j!=7 or section==3:
            phrase=lines[pair]; anchor=int(next(x.split(':')[0] for x in phrase.split() if not x.startswith('-')))
            motif(m,lead,phrase,anchor,.20 if section==0 else .222,12 if section==3 and lead in {'marimba','harp','lead','glass'} and j in (0,2,4,6) else 0)
        if feel in {'trot','rail','clock','pulse','walk','swing','dice'} and section in (1,3):
            m.play('rim',1.0 if feel in {'walk','trot','dice'} else 1.61,52,.22,.043)
            if j in (1,3,5) and feel in {'trot','rail','pulse','clock','swing'}: m.play('maraca',3.31,62,.21,.046)
        if section==3 and j in (0,2,4):
            m.play('harp',2.94,tones[-1]+12,.80,.095)
    m.space(.84 if feel!='stage' else 1.15,.72)
    dest.parent.mkdir(parents=True,exist_ok=True)
    # Circular filter guard and a sample-scale wrap, then a linked soft ceiling.
    guard=FS//4
    x=eq(np.concatenate((m.x[-guard:],m.x,m.x[:guard])),32,17400)[guard:-guard].copy()
    n=64
    midpoint=(x[0]+x[-1])*.5
    taper=np.cos(np.linspace(0,np.pi/2,n))[:,None]**2
    x[:n]+=(midpoint-x[0])*taper
    x[-n:]+=(midpoint-x[-1])*taper[::-1]
    x*=10**(-23/20)/max(float(np.sqrt(np.mean(x*x))),1e-6)
    x=.65*np.tanh(x/.65)
    assert np.isfinite(x).all()
    # FFmpeg avoids the long-Vorbis libsndfile encoder crash on macOS.
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le',
                    '-ar',str(FS),'-ac','2','-i','pipe:0','-c:a','vorbis','-strict','experimental','-q:a','5',
                    str(dest)],input=x.astype('<f4').tobytes(),check=True)
    print(slug,title,bpm,round(len(m.x)/FS,2),str(dest),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('takes',type=Path);p.add_argument('output',type=Path)
    p.add_argument('titles',nargs='*')
    args=p.parse_args()
    for instrument, note, take in load(args.takes):
        TAKES[instrument].append((note,take))
    for title in args.titles or PROGRAM:
        render(title,args.output/title/'opening-theme.ogg')
