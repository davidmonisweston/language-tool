/**
 * WAV audio fixture helpers for pronunciation pipeline tests.
 *
 * Generates minimal valid PCM WAV buffers without any external dependencies.
 * Use makeWavFixture() to produce synthetic audio for mock-mode tests, and
 * real recordings (checked-in .wav files) for live Azure integration tests.
 */

/** Write a little-endian 16-bit integer into a Buffer. */
function writeInt16LE(buf: Buffer, offset: number, value: number) {
  buf.writeInt16LE(value, offset);
}

/** Write a little-endian 32-bit integer into a Buffer. */
function writeUInt32LE(buf: Buffer, offset: number, value: number) {
  buf.writeUInt32LE(value, offset);
}

/**
 * Build a WAV buffer containing a pure sine wave tone.
 *
 * @param hz        Frequency of the tone in Hz (e.g. 440 for concert A)
 * @param sampleRate Sample rate expected by the speech API (16000 or 44100)
 * @param durationMs Duration in milliseconds
 */
export function makeWavFixture(
  hz = 440,
  sampleRate = 16_000,
  durationMs = 500
): Buffer {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataBytes = numSamples * 2; // 16-bit mono = 2 bytes per sample

  const buf = Buffer.alloc(44 + dataBytes);

  // RIFF header
  buf.write("RIFF", 0, "ascii");
  writeUInt32LE(buf, 4, 36 + dataBytes); // file size minus 8
  buf.write("WAVE", 8, "ascii");

  // fmt chunk
  buf.write("fmt ", 12, "ascii");
  writeUInt32LE(buf, 16, 16);          // chunk size
  buf.writeUInt16LE(1, 20);            // PCM = 1
  buf.writeUInt16LE(1, 22);            // mono
  writeUInt32LE(buf, 24, sampleRate);
  writeUInt32LE(buf, 28, sampleRate * 2); // byte rate
  buf.writeUInt16LE(2, 32);            // block align
  buf.writeUInt16LE(16, 34);           // bits per sample

  // data chunk header
  buf.write("data", 36, "ascii");
  writeUInt32LE(buf, 40, dataBytes);

  // PCM samples — sine wave at `hz`
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(16383 * Math.sin((2 * Math.PI * hz * i) / sampleRate));
    writeInt16LE(buf, 44 + i * 2, sample);
  }

  return buf;
}

/** Return a base64-encoded WAV fixture ready to pass to assessPronunciation(). */
export function makeWavBase64(hz = 440, sampleRate = 16_000, durationMs = 500): string {
  return makeWavFixture(hz, sampleRate, durationMs).toString("base64");
}

/** Assert that a Buffer starts with a valid RIFF WAV header. */
export function assertValidWav(buf: Buffer) {
  if (buf.slice(0, 4).toString("ascii") !== "RIFF") throw new Error("Missing RIFF marker");
  if (buf.slice(8, 12).toString("ascii") !== "WAVE") throw new Error("Missing WAVE marker");
  if (buf.slice(12, 16).toString("ascii") !== "fmt ") throw new Error("Missing fmt chunk");
}
