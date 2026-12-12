// Procedural WebAudio: a low archive drone underfoot, ticks for steps,
// chimes for seals, and one deep bell. Everything is synthesised, starts
// only after a user gesture, and is wrapped so audio can never break play.

export function createAudioEngine() {
  let context = null;
  let masterGain = null;
  let droneStarted = false;
  let muted = false;
  let stepFlip = false;

  function ensureStarted() {
    if (context) {
      if (context.state === "suspended") context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      context = new AudioCtor();
      masterGain = context.createGain();
      masterGain.gain.value = muted ? 0 : 0.55;
      masterGain.connect(context.destination);
      startAmbientDrone();
      return true;
    } catch (error) {
      context = null;
      return false;
    }
  }

  function startAmbientDrone() {
    if (!context || droneStarted) return;
    droneStarted = true;
    try {
      const droneGain = context.createGain();
      droneGain.gain.value = 0.045;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 320;
      const low = context.createOscillator();
      low.type = "sine";
      low.frequency.value = 58;
      const fifth = context.createOscillator();
      fifth.type = "triangle";
      fifth.frequency.value = 87.3;
      const slowBreath = context.createOscillator();
      slowBreath.type = "sine";
      slowBreath.frequency.value = 0.07;
      const breathDepth = context.createGain();
      breathDepth.gain.value = 0.018;
      slowBreath.connect(breathDepth);
      breathDepth.connect(droneGain.gain);
      low.connect(filter);
      fifth.connect(filter);
      filter.connect(droneGain);
      droneGain.connect(masterGain);
      low.start();
      fifth.start();
      slowBreath.start();
    } catch (error) {
      droneStarted = false;
    }
  }

  function tone({ frequency, endFrequency, type = "sine", seconds = 0.3, volume = 0.2, delay = 0 }) {
    if (!context || muted) return;
    try {
      const startAt = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startAt);
      if (endFrequency) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), startAt + seconds);
      }
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds);
      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start(startAt);
      oscillator.stop(startAt + seconds + 0.05);
    } catch (error) {
      // A silent bell is better than a crashed run.
    }
  }

  function noiseBurst({ seconds = 0.08, volume = 0.08, delay = 0, filterFrequency = 900 }) {
    if (!context || muted) return;
    try {
      const startAt = context.currentTime + delay;
      const frameCount = Math.max(1, Math.floor(context.sampleRate * seconds));
      const buffer = context.createBuffer(1, frameCount, context.sampleRate);
      const channel = buffer.getChannelData(0);
      let seed = 22222;
      for (let i = 0; i < frameCount; i += 1) {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        channel[i] = (seed / 0x40000000 - 1) * (1 - i / frameCount);
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFrequency;
      const gain = context.createGain();
      gain.gain.value = volume;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      source.start(startAt);
    } catch (error) {
      // Footsteps are decoration; ignore failures.
    }
  }

  return {
    ensureStarted,
    isMuted: () => muted,
    setMuted(nextMuted) {
      muted = nextMuted;
      if (masterGain && context) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.55, context.currentTime, 0.03);
      }
    },
    playFootstep() {
      stepFlip = !stepFlip;
      noiseBurst({ seconds: 0.05, volume: 0.05, filterFrequency: stepFlip ? 640 : 520 });
    },
    playClick() {
      tone({ frequency: 880, endFrequency: 660, type: "triangle", seconds: 0.09, volume: 0.08 });
    },
    playSeal() {
      const notes = [659.25, 783.99, 987.77, 1318.5];
      notes.forEach((frequency, index) => {
        tone({ frequency, type: "sine", seconds: 0.55, volume: 0.16, delay: index * 0.09 });
      });
    },
    playBrazier() {
      noiseBurst({ seconds: 0.35, volume: 0.1, filterFrequency: 1400 });
      tone({ frequency: 392, endFrequency: 523.25, type: "triangle", seconds: 0.4, volume: 0.1 });
    },
    playBell() {
      tone({ frequency: 196, type: "sine", seconds: 2.2, volume: 0.34 });
      tone({ frequency: 294.6, type: "sine", seconds: 1.7, volume: 0.16 });
      tone({ frequency: 523.25, type: "sine", seconds: 1.1, volume: 0.07 });
      noiseBurst({ seconds: 0.12, volume: 0.06, filterFrequency: 2400 });
    },
    playSting() {
      tone({ frequency: 740, endFrequency: 196, type: "sawtooth", seconds: 0.45, volume: 0.14 });
      tone({ frequency: 1108, endFrequency: 277, type: "square", seconds: 0.35, volume: 0.05, delay: 0.03 });
    },
    playGateOpen() {
      tone({ frequency: 130.81, type: "triangle", seconds: 1.1, volume: 0.22 });
      tone({ frequency: 196, type: "triangle", seconds: 1.1, volume: 0.16, delay: 0.12 });
      tone({ frequency: 261.63, type: "sine", seconds: 1.3, volume: 0.16, delay: 0.24 });
      noiseBurst({ seconds: 0.5, volume: 0.05, filterFrequency: 300 });
    },
    playDoorChord() {
      [261.63, 329.63, 392, 523.25].forEach((frequency, index) => {
        tone({ frequency, type: "sine", seconds: 1.6, volume: 0.15, delay: index * 0.1 });
      });
    },
    playGameOver() {
      tone({ frequency: 329.63, endFrequency: 164.81, type: "triangle", seconds: 1.6, volume: 0.18 });
      tone({ frequency: 220, endFrequency: 110, type: "sine", seconds: 2.0, volume: 0.16, delay: 0.25 });
    },
  };
}
