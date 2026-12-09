const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1]);
  reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
  reader.readAsDataURL(blob);
});

/** El audio del navegador (webm o mp4) se convierte a WAV mono 16 kHz, que Gemini admite. */
export async function toWav(blob: Blob) {
  const ctx = new AudioContext();
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer()).finally(() => ctx.close());
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(audio.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = audio; src.connect(off.destination); src.start();
  const samples = (await off.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVE"); text(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return base64(new Blob([view], { type: "audio/wav" }));
}

/** Reduce la foto antes de subirla (Vercel limita el tamaño de la petición). */
export async function prepareReceipt(file: File) {
  if (file.type === "application/pdf") {
    if (file.size > 3_000_000) throw new Error("El PDF supera los 3 MB");
    return { data: await base64(file), mimeType: "application/pdf" };
  }
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("No se pudo abrir la imagen. Usa JPG o PNG."); });
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.85));
  return { data: await base64(blob), mimeType: "image/jpeg" };
}
