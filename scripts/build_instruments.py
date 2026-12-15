"""Prepare the CC0 instrument banks. Python 3.10+, requests, numpy, scipy, ffmpeg and bsdtar."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import sleep
import argparse
import json
import re
import subprocess

import numpy as np
import requests
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
META = "https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments"
FREEPATS = "https://github.com/freepats/electric-guitar-FSBS-clean/releases/download/2026-08-07/EGuitarFSBS-clean-bridge-small-SFZ+FLAC-20260807.7z"
RATE = 32000
SECONDS = 4
QUICK_SECONDS = 3
NOTES = "C Cs D Ds E F Fs G Gs A As B".split()
STRINGS = ["HighE", "B", "G", "D", "A", "LowE"]
OPEN = [64, 59, 55, 50, 45, 40]


def fetch(url, path):
    if path.is_file() and path.stat().st_size > 500:
        return
    path.parent.mkdir(exist_ok=True, parents=True)
    for attempt in range(4):
        try:
            response = requests.get(url, timeout=(12, 50))
            response.raise_for_status()
            if path.suffix == ".ogg":
                assert response.content[:4] == b"OggS"
            path.write_bytes(response.content)
            return
        except (requests.RequestException, AssertionError):
            if attempt == 3:
                raise
            sleep(1 + attempt)


def meta_sources(source, name):
    kind = name if name == "piano" else name + "-guitar"
    url = META + "/meta-" + kind
    folder = source / name
    fetch(url + "/manifest.json", folder / "manifest.json")
    manifest = json.loads((folder / "manifest.json").read_text("utf8"))
    assert manifest["license"] == "CC0-1.0"
    available = {}
    for item in manifest["samples"]:
        fields = item["file"].split("_")
        note = fields[-2]
        pitch = (int(note[-1]) + 1) * 12 + NOTES.index(note[:-1])
        layer = int(fields[-3][3:5])
        string = 0 if name == "piano" else STRINGS.index(fields[1][6:]) + 1
        available[string, layer, pitch] = item["file"].replace(".wav", ".ogg")

    files = []
    for soft in (False, True):
        for string in ([0] if name == "piano" else range(1, 7)):
            velocity = (3 if name == "piano" else 2) - int(soft)
            if not string:
                pitches = list(range(40, 86, 3))
            else:
                frets = [0, 3, 7] if soft else [0, 2, 5, 8, 12]
                if string == 1:
                    frets.extend([11, 15] if soft else [15, 18])
                pitches = [OPEN[string - 1] + f for f in frets]
            for pitch in pitches:
                key = min((k for k in available if k[:2] == (string, velocity)),
                          key=lambda k: abs(k[2] - pitch))
                record = (folder / available[key], key[2], string, int(soft))
                if record not in files:
                    files.append(record)
    def download(item):
        path = item[0]
        fetch(url + "/ogg/" + path.name, path)

    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(download, files))
    return files


def electric_sources(source):
    archive = source / "electric.7z"
    fetch(FREEPATS, archive)
    folder = source / "electric"
    folder.mkdir(exist_ok=True, parents=True)
    # The Windows tar and bsdtar can read 7z files.
    subprocess.run(["tar", "-xf", archive, "-C", folder, "*.sfz", "*.flac"], check=True)
    sfz = next(folder.rglob("*.sfz"))
    zones = re.findall(r"pitch_keycenter=(\d+)[^<>]+?sample=([^\r\n]+)", sfz.read_text("utf8"))
    assert len(zones) == 13
    return [(sfz.parent / name, int(midi), 0, 0) for midi, name in zones]


def tuning_offset(samples, midi):
    # Estimate the pitch a little after the initial pick transient. Fit each
    # partial locally and take a weighted median so resonances have less impact.
    hz = 440 * 2 ** ((midi - 69) / 12)
    window = samples[RATE // 16:RATE * 7 // 10]
    bins = 131072
    spectrum = abs(np.fft.rfft(window * np.hanning(len(window)), n=bins))
    peaks = []
    for n in range(1, 6):
        center = hz * n * bins / RATE
        low, high = int(center * .954), int(center * 1.047)
        ix = low + spectrum[low:high].argmax()
        a, b, c = np.log(spectrum[ix-1:ix+2] + 1e-10)
        estimate = ix + .5 * (a - c) / (a - 2*b + c + 1e-12)
        peaks.append((1200 * np.log2(estimate / center), spectrum[ix] / n))
    middle = sum(weight for _, weight in peaks) / 2
    for cents, weight in sorted(peaks):
        middle -= weight
        if middle <= 0:
            return round(float(cents), 1)


def prepare(record):
    path, midi, string, soft = record
    raw = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", path, "-t", "5",
                                   "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"])
    x = np.frombuffer(raw, dtype="<f")
    x = signal.sosfilt(signal.butter(2, 42, "highpass", fs=RATE, output="sos"), x)
    peak = abs(x).max()
    assert peak > .001, path
    start = max(0, int(np.argmax(abs(x) >= .135 * peak)) - int(RATE * .007))
    x = x[start:]
    cents = tuning_offset(x, midi)
    if abs(cents) > 30:
        print("Check tuning:", path.name, cents, flush=True)
    # Calibrate every sample to A440 so alternate strings agree with the tuner.
    rate = 2 ** (-cents / 1200)
    x = np.interp(np.arange(0, len(x)-1, rate), np.arange(len(x)), x)
    x = x[:int(RATE * (SECONDS - .065))]
    x *= min(.65 / abs(x).max(), .139 / np.sqrt(np.mean(x[:RATE//2] ** 2)))
    fade = min(len(x)//2, int(RATE * .32))
    x[:32] *= np.linspace(0, 1, 32)
    x[-fade:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, fade))
    data = np.zeros(SECONDS * RATE, dtype="<f")
    data[:len(x)] = x
    return data, [midi, string, soft]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path, help="directory for raw source instruments")
    source = parser.parse_args().cache.resolve()
    dest = ROOT / "public" / "sounds"
    dest.mkdir(exist_ok=True, parents=True)
    index, quick = {}, {}
    for name in ["steel", "nylon", "electric", "piano"]:
        records = electric_sources(source) if name == "electric" else meta_sources(source, name)
        with ThreadPoolExecutor(max_workers=4) as pool:
            layers = list(pool.map(prepare, records))
        data = b"".join(x.tobytes() for x, _ in layers)
        index[name] = [key for _, key in layers]
        path = dest / f"{name}-1.mp3"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ac", "1",
                        "-ar", str(RATE), "-i", "-", "-codec:a", "libmp3lame", "-b:a", "96k",
                        "-map_metadata", "-1", path], input=data, check=True)
        print(name, len(records), path.stat().st_size, flush=True)
        # A small set of real notes starts playing before the full string and
        # velocity layers finish downloading. Reference the full map by index.
        if name == "electric":
            pitches = [41, 45, 52, 55, 59, 64, 71, 80, 85]
        elif name == "piano":
            pitches = list(range(40, 85, 6))
        else:
            pitches = OPEN + [69, 76, 82]
        quick[name] = []
        clips = []
        for pitch in pitches:
            ix = min(range(len(layers)), key=lambda i:
                abs(index[name][i][0] - pitch) +
                (8 if pitch in OPEN and index[name][i][1] not in (0, OPEN.index(pitch) + 1) else 0) +
                (1 if index[name][i][2] != int(name == "nylon") else 0))
            quick[name].append(ix)
            clip = layers[ix][0][:QUICK_SECONDS*RATE].copy()
            clip[-RATE//4:] *= np.linspace(1, 0, RATE//4)
            clips.append(clip.tobytes())
        small = dest / f"{name}-quick-1.mp3"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ac", "1",
                        "-ar", str(RATE), "-i", "-", "-codec:a", "libmp3lame", "-b:a", "64k",
                        "-map_metadata", "-1", small], input=b"".join(clips), check=True)
    (ROOT / "src" / "banks.json").write_text(json.dumps(
        dict(seconds=SECONDS, quickSeconds=QUICK_SECONDS, sampleRate=RATE, banks=index,
             quick=quick)) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
