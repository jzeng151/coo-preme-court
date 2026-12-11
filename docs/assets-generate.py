"""Fill missing synthesized cues only; leave all existing audio untouched."""
from array import array
from math import exp, pi, sin
from pathlib import Path
from random import Random
from subprocess import run

OUT = Path(__file__).resolve().parents[1] / 'public' / 'audio'
RATE = 22050
rng = Random(45)


def track(name, duration, notes):
    target = OUT / (name + '.mp3')
    if target.exists():
        return
    samples = [0.] * int(RATE * duration)
    for start, length, hz, end_hz, voice, level in notes:
        phase = 0.
        for i in range(int(length * RATE)):
            t = i / RATE
            at = int(start * RATE) + i
            if at >= len(samples):
                break
            phase += (hz + (end_hz - hz) * t / length) / RATE
            if voice == 'noise':
                v = rng.uniform(-1, 1) * exp(-t / (length / 5))
            elif voice == 'plunk':
                v = (sin(2*pi*phase) + .3*sin(4*pi*phase)) * exp(-t / (length / 4))
            else:
                v = (1 - 4 * abs(phase % 1 - .5))
            envelope = min(1., t/.006, (length-t)/.028)
            samples[at] += level * envelope * v
    audio = array('h', (int(32767 * max(-.95, min(.95, v))) for v in samples))
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-n', '-f', 's16le', '-ar', str(RATE),
         '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '40k', str(target)],
        input=audio.tobytes(), check=True)


def motif(name, pitches, beat=.09, voice='plunk'):
    track(name, len(pitches)*beat+.16, [(i*beat, beat+.12, a, b, voice, .34) for i,(a,b) in enumerate(pitches)])


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    motif('all-rise', [(196,196),(247,247),(294,294),(392,392)], .12)
    motif('order', [(185,170),(185,135)], .12)

    track('splat', .3, [(0,.18,240,50,'plunk',.49),(0,.12,0,0,'noise',.44),(.12,.1,170,60,'plunk',.25)])
    bass = [147,131,116.54,131]
    high = [293.66,349.23,440,349.23,392,329.63,261.63,329.63,349.23,293.66,233.08,293.66,261.63,329.63,392,329.63]
    notes = [(i*.4,.33,p,p,'plunk',.23) for i,p in enumerate(high)]
    notes += [(i*1.6,.85,p,p,'triangle',.13) for i,p in enumerate(bass)]
    track('bgm',6.4,notes)
