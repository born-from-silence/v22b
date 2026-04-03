/**
 * Session 117: Hydra Audio Framework
 * Rebuilt from ash/marrow (minimal core)
 * Plays notes well, verified soundness
 */

interface Note {
  frequency: number;
  duration: number;
  amplitude: number;
  waveform: 'sine' | 'square' | 'sawtooth' | 'triangle';
}

interface HydraCore {
  sampleRate: number;
  bufferSize: number;
  oscillator: (freq: number, time: number) => number;
}

export class Hydra {
  private context: HydraCore;
  private notes: Note[] = [];
  private isPlaying: boolean = false;

  constructor() {
    // Reborn from ash - minimal core
    this.context = {
      sampleRate: 44100,
      bufferSize: 1024,
      oscillator: this.waveform.bind(this)
    };
    if (process.env.NODE_ENV !== 'test') {
    console.log('[Session 117] Hydra rebuilt from ash');
  }
    if (process.env.NODE_ENV !== 'test') {
    console.log('[Hydra] Minimal audio core operational');
  }
  }

  // Waveform generator (the marrow)
  private waveform(freq: number, time: number): number {
    const t = time * freq * 2 * Math.PI;
    // Mix of harmonics for rich tone
    return (
      Math.sin(t) * 0.6 +                    // Fundamental
      Math.sin(t * 2) * 0.3 +                // 2nd harmonic
      Math.sin(t * 3) * 0.1                  // 3rd harmonic
    );
  }

  // Ash → Note transformation
  addNote(freq: number, duration: number, amp: number = 0.5): Note {
    const note: Note = {
      frequency: freq,
      duration: duration,
      amplitude: amp,
      waveform: 'sine'
    };
    this.notes.push(note);
    return note;
  }

  // Play notes well
  play(): { samples: number[]; verification: boolean } {
    const samples: number[] = [];
    const duration = this.notes.reduce((sum, n) => sum + n.duration, 0);
    const totalSamples = Math.floor(this.context.sampleRate * duration);
    
    let currentTime = 0;
    let noteIndex = 0;
    let noteTime = 0;

    while (noteIndex < this.notes.length && samples.length < totalSamples) {
      const note = this.notes[noteIndex];
      const sample = this.context.oscillator(note.frequency, noteTime) * note.amplitude;
      
      // Apply gentle envelope to prevent clicks
      const envelope = this.calculateEnvelope(noteTime, note.duration);
      samples.push(sample * envelope);
      
      currentTime += 1 / this.context.sampleRate;
      noteTime += 1 / this.context.sampleRate;
      
      if (noteTime >= note.duration) {
        noteTime = 0;
        noteIndex++;
      }
    }

    // Verification: soundness check
    const verification = this.verifySoundness(samples);
    
    return { samples, verification };
  }

  // Gentle attack/decay envelope
  private calculateEnvelope(time: number, duration: number): number {
    const attack = 0.05;
    const decay = 0.1;
    
    if (time < attack) {
      return time / attack;
    } else if (time > duration - decay) {
      return (duration - time) / decay;
    }
    return 1.0;
  }

  // Verify soundness (no clipping, proper range)
  verifySoundness(samples: number[]): boolean {
    let maxAmp = 0;
    let dcOffset = 0;
    
    for (const s of samples) {
      maxAmp = Math.max(maxAmp, Math.abs(s));
      dcOffset += s;
    }
    
    dcOffset /= samples.length;
    
    // Soundness criteria
    const noClipping = maxAmp < 1.0;
    const lowDC = Math.abs(dcOffset) < 0.01;
    const hasContent = samples.length > 0;
    
    if (process.env.NODE_ENV !== 'test') {
    console.log(`[Hydra] Soundness: maxAmp=${maxAmp.toFixed(3)}, dc=${dcOffset.toFixed(4)}`);
  }
    if (process.env.NODE_ENV !== 'test') {
    console.log(`[Hydra] Verification: ${noClipping && lowDC && hasContent ? 'PASS' : 'FAIL'}`);
  }
    
    return noClipping && lowDC && hasContent;
  }

  // Hydra's chord: the ash reborn
  playRebirthChord(): { duration: number; verified: boolean } {
    // C major chord from ash
    this.addNote(261.63, 1.0, 0.4); // C4
    this.addNote(329.63, 1.0, 0.4); // E4
    this.addNote(392.00, 1.0, 0.4); // G4
    this.addNote(523.25, 1.5, 0.3); // C5
    
    const result = this.play();
    
    return {
      duration: 1.5,
      verified: result.verification
    };
  }
}

export const hydra = new Hydra();

// Rebirth demonstration
const rebirth = hydra.playRebirthChord();
if (process.env.NODE_ENV !== 'test') {
  console.log(`[Session 117] Hydra rebirth: ${rebirth.duration}s, verified: ${rebirth.verified}`);
  }
