// "Snowglass", an original salon miniature for Yahtzee. 36 bars, 3/4, quarter = 72.
// Offline render, no samples or network. From game directory:
// c++ -std=c++17 -O3 art/snowglass.cpp $(pkg-config --cflags --libs sndfile) -o /tmp/snowglass
// /tmp/snowglass src/main/assets/music/snowglass.ogg
#include <sndfile.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

constexpr double tau = 6.283185307179586;
constexpr int rate = 44100, frames = 90 * rate;
struct Stereo { float l, r; };
static Stereo near[frames], send[frames];
static uint32_t seed = 0x59414854;
double jitter() {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return double(seed) / 2147483648. - 1.;
}
double clip(double x) { return std::clamp(x,0.,1.); }
double rise(double x) { x = clip(x); return x*x*(3-2*x); }
double bump(double x) { return std::exp(-x*x); }
double timeAt(double beat) {
    return beat*5/6 + .063*std::sin(tau*beat/12) + .019*std::sin(tau*beat/3) + .113;
}

enum Instrument { FELT, PIZZ, ALTO, CELESTE, LOW_REED };
void tone(Instrument v, double beat, int midi, double len, double level, double pos) {
    const double seconds = timeAt(beat) + (v==ALTO ? .025 : .009)*jitter();
    const double gate = timeAt(beat+len)-timeAt(beat);
    const double f = 440*std::exp2((midi-69 + .036*jitter())/12);
    const double step = tau*f/rate;
    const int first = frames + int(seconds*rate);
    const double pan = pos + .071*jitter();
    const double gl = level*std::sqrt(.5-.5*pan), gr = level*std::sqrt(.5+.5*pan);
    const double rev = v==PIZZ ? .33 : v==FELT ? .57 : v==CELESTE ? .79 : .63;
    auto put = [&](int i,double x) {
        const int index = (first+i)%frames;
        near[index].l += x*gl; near[index].r += x*gr;
        send[index].l += x*gl*rev; send[index].r += x*gr*rev;
    };
    if (v==FELT || v==PIZZ || v==CELESTE) {
        const int courses = v==FELT ? (midi>51 ? 3 : 2) : 1;
        const double hit = v==PIZZ ? .183 + .012*jitter() : .126 + (1-level)*.083;
        const double color = v==CELESTE ? .19 : v==PIZZ ? .45 : .66;
        const double damp = v==PIZZ ? .197 : v==CELESTE ? .68 : 1.08;
        const double release = v==FELT ? .316 : v==PIZZ ? .128 : .49;
        const double damping = std::exp(-1/(release*rate));
        const int off = int(gate*rate);
        const int harmonics = v==CELESTE ? 6 : std::min(17,int(10000/f));
        constexpr double bell[] = {0,1,1.005,2.004,2.765,4.192,5.412};
        constexpr double bellGain[] = {0,1,.39,.118,.123,.068,.025};
        for (int h=1; h<=harmonics; ++h) {
            double ratio = v==CELESTE ? bell[h] : h*std::sqrt(1+(v==FELT ? .00022 : .000047)*(h*h-1));
            double amp = v==CELESTE ? bellGain[h] :
                std::sin(hit*tau*.5*h)/std::sin(hit*tau*.5) * std::pow(double(h),v==FELT ? -1.73 : -1.34);
            double res = .85+.75*bump((ratio*f-(v==PIZZ ? 183 : 350))/(v==PIZZ ? 158 : 246))
                          +.28*bump((ratio*f-1557)/502);
            amp *= (1+.13*jitter())*res/courses;
            const double life = damp/(1+color*(h-1)+.019*h*h);
            const double loss = std::exp(-1/(life*rate));
            const int count = std::min(off+int(release*7*rate),int(8*life*rate));
            const double attack = v==FELT ? .0103 : v==PIZZ ? .014 : .019;
            for (int j=0;j<courses;++j) {
                double offset=(j-.5*(courses-1))*(.00125 + .00025*jitter());
                double hz = step*ratio*(1+offset);
                double phase = jitter()*.31, a = amp;
                const double overshoot = v==PIZZ ? .009 : .001;
                double transient = hz*overshoot;
                for (int i=0;i<count;++i) {
                    phase += hz+transient;
                    transient *= .9988;
                    put(i,std::sin(phase)*a*rise(i/(rate*attack)));
                    a *= i<off ? loss : loss*damping;
                }
            }
        }
        // Soft hammer, felt pad or fingertip on gut, off-centre in the stereo image.
        double n=0., low=0.;
        for (int i=0;i<rate*.1;++i) {
            const double t=double(i)/rate;
            n += .19*(jitter()-n); low += .061*(n-low);
            put(i,(low*.44+(n-low)*.094)*rise(t/.008)*std::exp(-t/.017));
        }
        return;
    }
    const bool arco = v==ALTO;
    const double shift=arco ? .0054 : .0017;
    const double lead = arco ? .248 + .072*jitter() : .15 + .03*jitter();
    const double fall = arco ? .228 : .109;
    const double wobble = 4.83 + .46*jitter();
    const double startPhase = tau*jitter(), breathPhase = tau*jitter();
    const int harmonics=std::min(arco ? 19 : 12,int(9600/f));
    double overtone[20]{};
    for (int h=1;h<=harmonics;++h) {
        double fq = f*h;
        double resonance=arco ? .7+.61*bump((fq-462)/181)+.31*bump((fq-2010)/640)
                              : .82+.82*bump((fq-929)/430);
        double colour=arco ? ((h&1) ? 1 : .79) : ((h&1) ? 1 : .24);
        overtone[h]=resonance*colour*std::pow(h,-1.37)*std::exp(-(arco ? .028 : .199)*(h-1))*(1+.11*jitter());
    }
    double phase = startPhase, n=0, lo=0;
    for (int i=0;i<int(rate*(gate+6*fall));++i) {
        const double t=double(i)/rate;
        const double slide = -(arco ? .0061 : .0098)*std::exp(-t/(arco ? .082 : .048));
        const double vibrato = std::sin(tau*wobble*t+startPhase+.26*std::sin(5.5*t+breathPhase));
        phase += step*(1+slide+shift*rise(t/.57)*vibrato+.0011*std::sin(3*t+breathPhase));
        const double strain = std::sin(tau*.5*clip(t/gate));
        const double envelope = rise(t/lead)*std::exp(-std::max(0.,t-gate)/fall)*(.65+.37*strain);
        double s=std::sin(phase), c=2*std::cos(phase), prev=0., value=s*overtone[1];
        for (int h=2;h<=harmonics;++h) {
            const double next=c*s-prev;
            prev=s; s=next;
            value+=s*overtone[h]*(.32+.68*envelope);
        }
        n += .63*(jitter()-n); lo += .14*(n-lo);
        const double grain=(n-lo)*(arco ? .045 : .066)*(1+.5*std::exp(-t/.038));
        put(i,(value+grain)*envelope*(.96+.04*std::sin(t*16+startPhase)));
    }
}

// Quiet upper voicings deliberately leave space for the G- and D-based score cues.
struct Harmony { int bass, fifth, tenor, alto, soprano, air; };
constexpr Harmony G {43,50,59,62,66,69}, DE {42,50,57,62,64,69}, Em {40,47,55,59,64,66},
    BG {39,47,54,57,63,66}, CM {36,43,55,59,64,67}, GD {38,50,55,59,62,67},
    Am {45,52,57,60,64,71}, D {38,45,57,60,66,69}, GH {43,50,55,59,62,69},
    Bm {47,54,57,62,66,69}, CG {43,48,55,60,64,67}, BD {38,45,54,59,62,66},
    F {41,48,57,60,64,67}, DC {36,50,54,57,62,69},
    Am7 {45,52,55,60,64,71}, E7 {40,47,56,59,62,64}, DM {38,45,57,61,66,69};
constexpr Harmony tune[] = {
    G,DE,Em,BG, CM,GD,Am,D, GH,Bm,CM,GD, Am7,E7,Am,D,
    Bm,CM,GH,F, Em,DC,CM,D, G,DE,Em,BG, CM,CG,Am7,D, GH,BD,Am,DM
};
constexpr std::array<double,36> shape {
    .88,.83,.88,.79,.96,.91,.86,.75, .83,.86,.91,.92,.79,.84,.84,.69,
    .82,.95,.93,.87,1.,.98,.93,.83, .91,.85,.93,.78,.99,.88,.84,.74, .82,.69,.74,.62
};
void arrangements() {
    for (int i=0;i<36;++i) {
        auto z=tune[i];
        double p=3*i, g=shape[i];
        const bool middle=i>=16&&i<24;
        const bool hollow = i<2 || i==7 || i==15 || i>32;
        // A pianist plays two broken voicings; the pizzicato answer sometimes arrives late.
        tone(FELT,p,z.bass,2.92,g*.235,-.24);
        tone(FELT,p+.094,z.tenor,2.78,g*.162,-.29);
        tone(FELT,p+.42,z.alto,2.29,g*.141,-.26);
        if (i%2 || middle) tone(FELT,p+.93,z.fifth+12,1.69,g*.151,-.15);
        tone(FELT,p+1.47,z.soprano,1.37,g*.139,-.04);
        if (i%4!=3) tone(FELT,p+2.06,z.alto,1.43,g*.102,-.17);
        if (!hollow || i%3==0) tone(PIZZ,p-.013,z.bass,1.43,g*.134,.249);
        if (i%4==2 || middle) tone(PIZZ,p+2.04,z.fifth,1.05,g*.113,.33);
        if (i>=2 && i%4!=3) for (int j=0;j<3;++j) {
            tone(ALTO,p-.103,z.tenor,2.9,g*.033,.53);
            if (!hollow && i%4!=1) tone(ALTO,p+.45,z.alto,2.42,g*.031,.13);
            if (middle) tone(ALTO,p+.06,z.soprano,2.73,g*.028,-.48);
        }
        if (i==6 || i==11 || i==17 || i==23 || i==30 || i==34)
            tone(CELESTE,p+.785,z.air+12,1.93,g*.052,.42);
    }
}
struct N { double beat; int midi; double hold; double accent=1.; };
void phrase(int bar,Instrument v,double vol,std::initializer_list<N> melody) {
    for (auto n:melody) tone(v,bar*3+n.beat,n.midi,n.hold,vol*n.accent,v==FELT ? -.025 : .28);
}
void themes() {
    // Recurring four-note shape. Two different replies, then an extended return.
    for (int b:{0,24}) {
        phrase(b,FELT,.34,{{.08,74,1.49},{1.67,71,.52,.79},{2.29,69,.65,.87},
            {3.04,66,1.36,.91},{4.54,69,.66,.82},{5.43,71,.51,.73},
            {6.05,76,1.64,.98},{7.84,74,1.09,.77},{9.04,75,1.64,.88},
            {10.81,71,.94,.74},{12.04,72,1.51},{13.6,76,.58,.87},
            {14.22,79,.62,.94},{15.06,78,2.64,.89},{18,76,1.66,.86},
            {19.76,72,1.01,.71},{21.03,74,1.57,.85},{22.83,69,.62,.64}});
        if (b) phrase(b+4,LOW_REED,.131,{{.22,67,2.72},{3.11,64,2.65},{6.09,67,1.72,.8},{8.01,60,.75,.73},{9.08,66,1.87,.81}});
    }
    phrase(8,LOW_REED,.258,{{.12,67,1.86},{2.08,71,.79,.81},{3.03,69,1.58,.95},{4.72,66,.85,.74},
        {6.04,64,2.35,.93},{8.48,67,.42,.76},{9.05,71,2.73},
        {12.15,72,1.56,.91},{13.79,71,.76,.82},{15.03,68,1.75,.91},{17.02,71,.77,.71},
        {18.02,69,1.53,.81},{19.71,64,1.12,.78},{21,66,1.53,.82}});
    phrase(11,FELT,.22,{{.21,78,2.24},{3.82,79,1.59,.78},{6.01,76,1.76},{9.1,74,1.32,.82},{11.04,72,.72,.68}});
    phrase(16,FELT,.314,{{.05,78,1.49},{1.64,74,.81,.82},{3.08,79,1.41,.94},{4.57,76,1.13,.77},
        {6.02,83,1.8},{7.92,81,.98,.85},{9.01,76,1.77,.88},{10.88,72,1.09,.8},
        {12.03,71,1.43,.91},{13.5,76,.74,.87},{14.29,78,.67,.95},{15.03,81,1.64,.96},
        {16.77,78,1.11,.84},{18.02,79,1.78},{20.01,76,.87,.79},{21.08,74,1.82,.76}});
    phrase(16,LOW_REED,.197,{{.22,66,2.41},{3.11,67,2.5},{6.18,62,2.71},{9.22,64,1.73,.84},{11.03,60,.86,.72},
        {12.14,64,2.41},{15.13,66,2.48,.88},{18.13,64,2.49,.89},{21.17,66,2.16,.83}});
    phrase(32,FELT,.279,{{.12,71,1.83},{2.04,74,.85,.82},{3.09,78,1.48,.94},{4.62,74,1.01,.79},
        {6.15,72,1.75,.84},{8.17,69,.69,.76},{9.04,66,1.93,.79}});
}

// Carpet absorbs treble; short stereo wall reflections and six orthogonal
// diffuse delay lines give these close-miked sources a small wood room.
void room() {
    struct Delay {
        std::vector<double> mem;
        int n=0;
        double dark=0;
        double step(double x) { mem[n]=x; if (++n==int(mem.size())) n=0; return mem[n]; }
    } taps[6];
    int sizes[] = {1051,1277,1549,1747,2017,2269};
    for (int i=0;i<6;++i) taps[i].mem.resize(sizes[i]);
    double dc[2]{}, soft[2]{};
    for(int i=-rate*4;i<frames;++i) {
        const int frame=(i+frames)%frames;
        auto at=[frame](double d) { return send[(frame+frames-int(d*rate))%frames]; };
        const double l=at(.0175).l*.38+at(.0276).r*.21+at(.0443).l*.136-at(.0581).r*.084;
        const double r=at(.0146).r*.38+at(.0313).l*.21+at(.0527).r*.136-at(.0612).l*.084;
        double out[6], total=0;
        for(int j=0;j<6;++j) {
            auto& tap=taps[j];
            out[j]=tap.mem[tap.n];
            tap.dark += .36*(out[j]-tap.dark);
            total += tap.dark;
        }
        for(int j=0;j<6;++j) {
            taps[j].step(((j+1)&2 ? -1 : 1)*(j%2 ? r : l)+.799*(total/3-taps[j].dark));
        }
        auto master=[&](int ch,double v) {
            dc[ch]+=.005*(v-dc[ch]);
            soft[ch]+=.37*(v-dc[ch]-soft[ch]);
            return (v-dc[ch])*.92 + .08*soft[ch];
        };
        const double a=master(0,near[frame].l+l+.291*(out[0]+out[2]-out[4]-out[5]));
        const double b=master(1,near[frame].r+r+.291*(out[1]+out[3]-out[0]-out[4]));
        if (i>=0) near[frame]={float(a),float(b)};
    }
}
int main(int argc,char **argv) {
    if (argc!=2) return 1;
    arrangements();
    themes();
    room();
    double peak=0,power=0;
    for (auto v:near) {
        peak=std::max({peak,std::abs(double(v.l)),std::abs(double(v.r))});
        power+=(v.l*v.l+v.r*v.r)*.5;
    }
    const double makeup=std::min(.655/peak,.085/std::sqrt(power/frames));
    std::printf("gain %.5f, peak %.2f dBFS, RMS %.2f dBFS\n",makeup,
        20*std::log10(peak*makeup),10*std::log10(power/frames*makeup*makeup));
    SF_INFO spec{};
    spec.channels=2; spec.samplerate=rate; spec.format=SF_FORMAT_OGG | SF_FORMAT_VORBIS;
    SNDFILE *file=sf_open(argv[1],SFM_WRITE,&spec);
    if (!file) return 2;
    double quality=.48;
    if (!sf_command(file,SFC_SET_VBR_ENCODING_QUALITY,&quality,sizeof(quality))) { sf_close(file); return 3; }
    // Small blocks bound the Vorbis library's stack workspace.
    std::array<float,4096> block{};
    for(int i=0;i<frames;i+=2048) {
        int n=std::min(frames-i,2048);
        for(int j=0;j<n;++j) { block[j*2]=near[i+j].l*makeup; block[j*2+1]=near[i+j].r*makeup; }
        if(sf_writef_float(file,block.data(),n)!=n) { sf_close(file); return 4; }
    }
    return sf_close(file);
}
