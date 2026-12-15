import * as Tone from "tone";

import XylophoneMp3 from "tonejs-instrument-xylophone-mp3";
import FluteMp3 from "tonejs-instrument-flute-mp3";
import FrenchHornMp3 from "tonejs-instrument-french-horn-mp3";
import TubaMp3 from "tonejs-instrument-tuba-mp3";
import impulse from "./ir.wav";

import { UI } from ".";

const CIRCLE_OF_FIFTHS = {
  0: "C",
  1: "G",
  2: "D",
  3: "A",
  4: "E",
  5: "B",
  6: "F#/Gb",
  7: "C#/Db",
  8: "G#/Ab",
  9: "D#/Eb",
  10: "A#/Bb",
  11: "F",
};

const SCALES = {
  C: { circleOfFifthsIndex: 0, chromaticIndex: 0 },
  G: { circleOfFifthsIndex: 1, chromaticIndex: 7 },
  D: { circleOfFifthsIndex: 2, chromaticIndex: 2 },
  A: { circleOfFifthsIndex: 3, chromaticIndex: 9 },
  E: { circleOfFifthsIndex: 4, chromaticIndex: 4 },
  B: { circleOfFifthsIndex: 5, chromaticIndex: 11 },
  "F#/Gb": { circleOfFifthsIndex: 6, chromaticIndex: 6 },
  "C#/Db": { circleOfFifthsIndex: 7, chromaticIndex: 1 },
  "G#/Ab": { circleOfFifthsIndex: 8, chromaticIndex: 8 },
  "D#/Eb": { circleOfFifthsIndex: 9, chromaticIndex: 3 },
  "A#/Bb": { circleOfFifthsIndex: 10, chromaticIndex: 10 },
  F: { circleOfFifthsIndex: 11, chromaticIndex: 5 },
};

const MAJOR_SCALE_INTERVAL = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE_INTERVAL = [0, 2, 3, 5, 7, 8, 10];
const LYDIAN_SCALE_INTERVAL = [0, 2, 4, 6, 7, 9, 11];
const PHRYGIAN_SCALE_INTERVAL = [0, 1, 3, 5, 7, 8, 10];
const LOCRIAN_MAJOR_SCALE_INTERVAL = [0, 2, 4, 5, 6, 8, 10];
const LOCRIAN_SCALE_INTERVAL = [0, 1, 3, 5, 6, 8, 10];

const CHORDS = [
  [0, 2, 4],
  [3, 5, 7],
  [4, 6, 8],
];

export class MusicPlayer {
  constructor({ guided = false } = {}) {
    this.outputMIDI = undefined;

    this.browserInstrument = {};
    this.mode = "NONE";
    this.fade = guided ? 0 : 1;
    this.guided = guided;
    this.rampProgress = 0;
    this.reset();
  }

  reset() {
    this.currentKey = "C";
    this.prevAvgHeading = 0;
  }

  advanceCrescendo(elapsed, duration, step) {
    if (this.fade === 1 || this.mode === "NONE") return;
    // Join the poem at silence even when autoplay or sample loading delays
    // the first note. Allow at least three seconds for a late entrance.
    if (this.rampProgress === 0)
      this.rampDuration = Math.max(3000, duration - elapsed);
    this.rampProgress = Math.min(
      1,
      this.rampProgress + step / this.rampDuration
    );
    const t = this.rampProgress;
    this.fade = t * t * (3 - 2 * t);
    this.master?.gain.linearRampTo(this.fade, 0.05);
  }

  async prepareInstruments() {
    if (!this.convolver) {
      // Route both the dry samples and their reverb through the same fade.
      if (this.guided) this.master = new Tone.Gain(this.fade).toDestination();
      const output = this.master ?? Tone.getDestination();
      this.convolver = new Tone.Convolver(impulse).connect(output);
      this.browserInstrument = {
        tuba: new TubaMp3(),
        frenchHorn: new FrenchHornMp3(),
        flute: new FluteMp3(),
        xylophone: new XylophoneMp3(),
      };
      for (const instrument of Object.values(this.browserInstrument)) {
        instrument.release = 1;
        instrument.connect(output);
        instrument.connect(this.convolver);
      }
    }
    await Tone.loaded();
    if (Object.values(this.browserInstrument).some((i) => !i.loaded))
      throw Error("Couldn't load the orchestra. Reload to try again.");
  }

  async switchMode(mode) {
    if (mode === "MIDI") {
      if (!navigator.requestMIDIAccess)
        throw Error("Web MIDI is unavailable in this browser.");
      const access = await navigator.requestMIDIAccess();
      const output = access.outputs.values().next().value;
      if (!output) throw Error("Connect a MIDI output and try again.");
      this.outputMIDI = output;
    }
    if (mode === "BROWSER") {
      await Tone.start();
      await this.prepareInstruments();
    }
    this.mode = mode;
  }

  async playNoteInBrowser(midiNote, duration, velocity, channel) {
    const scaledVelocity = (velocity / 10000) * Number(UI.volume.value);
    switch (channel) {
      case 0:
        this.browserInstrument.tuba.triggerAttackRelease(
          midiToNoteString(midiNote),
          duration / 1000,
          Tone.now(),
          scaledVelocity * 0.5
        );
        break;
      case 1:
        this.browserInstrument.frenchHorn.triggerAttackRelease(
          midiToNoteString(midiNote),
          duration / 1000,
          Tone.now(),
          scaledVelocity
        );
        break;
      case 2:
        this.browserInstrument.flute.triggerAttackRelease(
          midiToNoteString(midiNote),
          duration / 1000,
          Tone.now(),
          scaledVelocity
        );
        break;
      case 3:
        this.browserInstrument.xylophone.triggerAttackRelease(
          midiToNoteString(midiNote),
          duration / 1000,
          Tone.now(),
          scaledVelocity * 0.7
        );
        break;
    }
  }

  async play(note, duration, velocity = 100, channel = 0) {
    if (this.mode === "BROWSER") {
      await this.playNoteInBrowser(
        note,
        duration,
        this.guided ? velocity : velocity * this.fade,
        channel
      );
    } else if (this.mode === "MIDI") {
      const scaledVelocity = Math.min(
        127,
        Math.round((velocity * this.fade * 2 * Number(UI.volume.value)) / 100)
      );
      this.outputMIDI.send([0x90 | channel, note, scaledVelocity]);
      setTimeout(
        () => this.outputMIDI.send([0x80 | channel, note, 0x00]),
        duration
      );
      await sleep(duration);
    }
  }

  stopAll() {
    if (this.mode === "BROWSER") {
      for (const instrument of Object.values(this.browserInstrument))
        instrument.releaseAll();
    } else if (this.mode === "MIDI") {
      for (let i = 0; i < 16; i++) this.outputMIDI.send([0xb0 | i, 0x7b, 0]);
    }
  }

  processFlockMovement(currentAvgHeading) {
    const headingDelta = currentAvgHeading - this.prevAvgHeading;
    const headingDeltaAbs = Math.abs(headingDelta);
    const keyChange =
      Math.floor(headingDeltaAbs / 30) * Math.sign(headingDelta);
    this.currentKey =
      CIRCLE_OF_FIFTHS[
        (((SCALES[this.currentKey ?? "C"].circleOfFifthsIndex + keyChange) %
          12) +
          12) %
          12
      ];
    this.prevAvgHeading = currentAvgHeading;
  }

  getCurrentCirclePos() {
    return SCALES[this.currentKey].circleOfFifthsIndex * 30;
  }

  getNotesToPlay(octave, chords = false, dissonant = false, minor = false) {
    let key = this.currentKey;
    if (dissonant) {
      key =
        CIRCLE_OF_FIFTHS[
          (((SCALES[this.currentKey].circleOfFifthsIndex + 6) % 12) + 12) % 12
        ];
    }
    const baseNote = 60 + SCALES[key].chromaticIndex + octave * 12;
    const scale = generateMajorKeyNotes(baseNote, minor, 2);
    let notes = [];
    if (chords) {
      notes = CHORDS[Math.floor(Math.random() * CHORDS.length)].map(
        (i) => scale[i]
      );
    } else {
      notes = [scale[Math.floor(Math.random() * scale.length)]];
    }
    return notes;
  }
}

// Assisted by ChatGPT
function midiToNoteString(midiNote) {
  const noteNames = [
    "C",
    "C#",
    "D",
    "D#",
    "E",
    "F",
    "F#",
    "G",
    "G#",
    "A",
    "A#",
    "B",
  ];
  const octave = Math.floor(midiNote / 12) - 1;
  const noteIndex = midiNote % 12;
  const noteName = noteNames[noteIndex];
  return noteName + octave;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateMajorKeyNotes(startingNote, minor = false, octaves = 1) {
  const scaleIntervals = minor ? PHRYGIAN_SCALE_INTERVAL : MAJOR_SCALE_INTERVAL;

  const notes = [];

  for (let o = 0; o < octaves; o += 1) {
    for (let i = 0; i < scaleIntervals.length; i += 1) {
      const note = startingNote + o * 12 + scaleIntervals[i];
      notes.push(note);
    }
  }

  return notes;
}
