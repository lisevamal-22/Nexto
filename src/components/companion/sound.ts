/** Three soft notes made here, under a second. No files, nothing from outside. */
export function playDone() {
  try {
    const context = new AudioContext(), start = context.currentTime + 0.02;
    [392, 494, 587].forEach((pitch, index) => {
      const note = context.createOscillator(), level = context.createGain(), at = start + index * 0.13;
      note.type = "sine"; note.frequency.value = pitch;
      level.gain.setValueAtTime(0, at); level.gain.linearRampToValueAtTime(0.07, at + 0.03); level.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      note.connect(level).connect(context.destination); note.start(at); note.stop(at + 0.45);
    });
    setTimeout(() => void context.close(), 1200);
  } catch { /* Without sound everything works the same. */ }
}
