/** Contoh per langkah. Pada 24 kHz satu langkah sekitar 5 milidetik. */
export const HOP = 128;
export const RATE = 24000;
const SIZE = HOP * 2;
const BINS = HOP + 1;
/** Gema yang datang sampai sekitar 0,4 detik setelah keluar dari speaker masih bisa dibuang. */
const PARTS = 76;
/** Seberapa cepat perkiraan jalur gema boleh berubah, misalnya saat HP dipindah. */
const KEEP = 0.999 ** 2;
/** Frekuensi yang bersebelahan dinilai bersama. */
const BAND = 4;
/** Selama jalur gemanya belum dikenali, mic ditutup saat speaker bersuara, paling lama sekian langkah. */
const LEARN = Math.round((1.5 * RATE) / HOP);

/**
 * Sisa yang sekian kali lebih keras dari sisa gema yang biasa berarti ada orang bicara, dengan batas bawah dan atas.
 * Batasnya dari simulasi: di bawah 0,025 hampir semuanya gema, di atas 0,05 hampir semuanya orang.
 */
const VOICED = { times: 8, least: 0.025, most: 0.05 };
/** Mic tetap terbuka sekian langkah setelah kata terakhir. */
const HOLD = 44;

/** Keraguan awal. Gema di HP jarang lebih keras dari speakernya sendiri. */
const DOUBT = 0.003;

type Wave = Float64Array;

/** FFT radix 2 di tempat. */
class Fourier {
  private readonly cos = new Float64Array(HOP);
  private readonly sin = new Float64Array(HOP);
  private readonly flip = new Uint16Array(SIZE);

  constructor() {
    for (let i = 0; i < HOP; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / SIZE);
      this.sin[i] = Math.sin((2 * Math.PI * i) / SIZE);
    }
    const bits = Math.log2(SIZE);
    for (let i = 0; i < SIZE; i++) for (let b = 0; b < bits; b++) if (i & (1 << b)) this.flip[i] |= 1 << (bits - 1 - b);
  }

  run(re: Wave, im: Wave, back = false): void {
    for (let i = 0; i < SIZE; i++) {
      const j = this.flip[i];
      if (j <= i) continue;
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
    for (let half = 1; half < SIZE; half *= 2) {
      const skip = HOP / half;
      for (let k = 0; k < half; k++) {
        const c = this.cos[k * skip];
        const s = back ? this.sin[k * skip] : -this.sin[k * skip];
        for (let a = k; a < SIZE; a += half * 2) {
          const b = a + half;
          const r = re[b] * c - im[b] * s;
          const q = re[b] * s + im[b] * c;
          re[b] = re[a] - r;
          im[b] = im[a] - q;
          re[a] += r;
          im[a] += q;
        }
      }
    }
    if (back) for (let i = 0; i < SIZE; i++) {
      re[i] /= SIZE;
      im[i] /= SIZE;
    }
  }
}

/** Satu suara yang keluar dari speaker, beserta perkiraan pantulannya sampai ke mic. */
class Path {
  readonly xr = new Float64Array(PARTS * BINS);
  readonly xi = new Float64Array(PARTS * BINS);
  readonly wr = new Float64Array(PARTS * BINS);
  readonly wi = new Float64Array(PARTS * BINS);
  /** Keraguan atas tiap bagian perkiraan. Makin ragu, makin cepat belajar. */
  readonly doubt = new Float64Array(PARTS * BINS).fill(DOUBT);
  readonly last = new Float64Array(HOP);

  forget(): void {
    this.wr.fill(0);
    this.wi.fill(0);
    this.doubt.fill(DOUBT);
  }
}

/**
 * Peredam gema dua arah: pantulan speaker dikurangi dari rekaman mic, sisanya ditekan per frekuensi,
 * jadi semua orang bisa bicara bersamaan. Intinya filter Kalman per frekuensi (Enzner dan Vary, 2006),
 * yang berhenti belajar sendiri saat orangnya ikut bicara.
 */
export class Canceller {
  private readonly fft = new Fourier();
  private readonly paths: Path[];
  private head = 0;
  private fix = 0;
  private readonly re = new Float64Array(SIZE);
  private readonly im = new Float64Array(SIZE);
  private readonly echo = new Float64Array(HOP);
  private readonly near = new Float64Array(BINS);
  private readonly spread = new Float64Array(BINS);
  private readonly window = Float64Array.from({ length: SIZE }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / SIZE));
  private readonly lastE = new Float64Array(HOP);
  private readonly lastY = new Float64Array(HOP);
  private readonly tail = new Float64Array(HOP);
  private readonly wake = new Float64Array(BINS);
  private readonly gain = new Float64Array(BINS).fill(1);
  private readonly rest = new Float64Array(Math.ceil(BINS / BAND)).fill(1);
  private learned = 0;
  private loudIn = 0;
  private loudOut = 0;
  private sounding = 0;
  private peak = 0;
  private sure = 0;
  /** Sisa gema yang biasa di HP ini. */
  private usual = 0.005;
  private hold = 0;
  private door = 1;

  constructor(speakers = 1) {
    this.paths = Array.from({ length: speakers }, () => new Path());
  }

  /** Semua larik sepanjang HOP. Hasilnya terlambat satu langkah. */
  process(speakers: ArrayLike<number>[], mic: ArrayLike<number>, out: Float32Array): void {
    const { re, im, fft, paths, echo, spread } = this;
    this.head = (this.head + PARTS - 1) % PARTS;
    const at = this.head * BINS;
    let played = 0;
    paths.forEach((p, n) => {
      const x = speakers[n];
      re.set(p.last);
      im.fill(0);
      for (let i = 0; i < HOP; i++) {
        const v = x?.[i] ?? 0;
        re[HOP + i] = p.last[i] = v;
        played += v * v;
      }
      fft.run(re, im);
      for (let k = 0; k < BINS; k++) {
        p.xr[at + k] = re[k];
        p.xi[at + k] = im[k];
      }
    });
    this.sounding = played / HOP > 1e-6 ? PARTS : Math.max(0, this.sounding - 1);

    // Perkiraan gema dari suara speaker yang lewat.
    re.fill(0);
    im.fill(0);
    spread.fill(0);
    for (const p of paths) for (let j = 0; j < PARTS; j++) {
      const x = ((this.head + j) % PARTS) * BINS;
      const w = j * BINS;
      for (let k = 0; k < BINS; k++) {
        const a = p.xr[x + k];
        const b = p.xi[x + k];
        re[k] += a * p.wr[w + k] - b * p.wi[w + k];
        im[k] += a * p.wi[w + k] + b * p.wr[w + k];
        spread[k] += (a * a + b * b) * p.doubt[w + k];
      }
    }
    this.mirror();
    fft.run(re, im, true);
    let before = 0;
    let after = 0;
    for (let i = 0; i < HOP; i++) {
      const y = re[HOP + i];
      echo[i] = y;
      before += mic[i] * mic[i];
      after += (mic[i] - y) ** 2;
    }
    if (this.sounding) {
      this.loudIn += (before - this.loudIn) * 0.025;
      this.loudOut += (after - this.loudOut) * 0.025;
      if (played / HOP > 1e-6 && this.learned < LEARN) this.learned = this.loudOut * 4 < this.loudIn && this.learned > 24 ? LEARN : this.learned + 1;
      if (this.loudOut > this.loudIn * 3 + 1e-6) {
        for (const p of paths) p.forget();
        this.loudOut = this.loudIn;
      }
    }

    re.fill(0);
    im.fill(0);
    for (let i = 0; i < HOP; i++) re[HOP + i] = mic[i] - echo[i];
    fft.run(re, im);
    if (this.sounding) this.learn();
    this.clean(mic, out);
  }

  /** Perbaiki perkiraan dari sisa yang belum terbuang. `re` dan `im` berisi spektrum sisanya. */
  private learn(): void {
    const { re, im, near, spread, paths, fft } = this;
    for (let k = 0; k < BINS; k++) near[k] += (re[k] * re[k] + im[k] * im[k] - near[k]) * 0.2;
    for (const p of paths) for (let j = 0; j < PARTS; j++) {
      const x = ((this.head + j) % PARTS) * BINS;
      const w = j * BINS;
      for (let k = 0; k < BINS; k++) {
        const a = p.xr[x + k];
        const b = p.xi[x + k];
        const step = p.doubt[w + k] / (spread[k] + near[k] + 1e-6);
        p.wr[w + k] += step * (a * re[k] + b * im[k]);
        p.wi[w + k] += step * (a * im[k] - b * re[k]);
        p.doubt[w + k] = KEEP * Math.max(0, 1 - 0.5 * step * (a * a + b * b)) * p.doubt[w + k] + (1 - KEEP) * (p.wr[w + k] ** 2 + p.wi[w + k] ** 2) + 1e-10;
      }
    }
    // Buang bagian yang tidak mungkin ada di jalur asli, beberapa bagian tiap langkah.
    for (const p of paths) for (let n = 0; n < 4; n++) {
      const w = ((this.fix + n) % PARTS) * BINS;
      for (let k = 0; k < BINS; k++) {
        re[k] = p.wr[w + k];
        im[k] = p.wi[w + k];
      }
      this.mirror();
      fft.run(re, im, true);
      re.fill(0, HOP);
      im.fill(0);
      fft.run(re, im);
      for (let k = 0; k < BINS; k++) {
        p.wr[w + k] = re[k];
        p.wi[w + k] = im[k];
      }
    }
    this.fix = (this.fix + 4) % PARTS;
  }

  /** Tekan sisa gema per frekuensi, tanpa menyentuh frekuensi yang berisi suara orangnya. */
  private clean(mic: ArrayLike<number>, out: Float32Array): void {
    const { re, im, fft, window, echo, wake, gain, rest } = this;
    // Dua sinyal nyata sekaligus: sisa di bagian nyata, gema di bagian khayal.
    for (let i = 0; i < HOP; i++) {
      const e = mic[i] - echo[i];
      re[i] = this.lastE[i] * window[i];
      im[i] = this.lastY[i] * window[i];
      re[HOP + i] = e * window[HOP + i];
      im[HOP + i] = echo[i] * window[HOP + i];
      this.lastE[i] = e;
      this.lastY[i] = echo[i];
    }
    fft.run(re, im);
    const er = new Float64Array(BINS);
    const ei = new Float64Array(BINS);
    for (let from = 0, n = 0; from < BINS; from += BAND, n++) {
      const to = Math.min(BINS, from + BAND);
      let left = 1e-12;
      let gone = 0;
      for (let k = from; k < to; k++) {
        const m = (SIZE - k) % SIZE;
        er[k] = (re[k] + re[m]) / 2;
        ei[k] = (im[k] - im[m]) / 2;
        const yr = (im[k] + im[m]) / 2;
        const yi = (re[m] - re[k]) / 2;
        wake[k] = Math.max(yr * yr + yi * yi, wake[k] * 0.87);
        left += er[k] * er[k] + ei[k] * ei[k];
        gone += wake[k];
      }
      if (gone > 1e-5) {
        const seen = Math.min(2, left / gone);
        // Lonjakan besar berarti orangnya ikut bicara, bukan gemanya yang membesar.
        rest[n] += (seen - rest[n]) * (seen < rest[n] ? 0.05 : seen < 3 * rest[n] ? 0.015 : 0.0004);
      }
      const want = Math.max(0, 1 - (3.5 * rest[n] * gone) / left);
      for (let k = from; k < to; k++) gain[k] += (want - gain[k]) * (want > gain[k] ? 0.4 : 0.45);
    }
    const all = this.voiced(er, ei) ? 1 : 0;
    this.door += (all - this.door) * (all ? 0.45 : 0.2);
    for (let k = 0; k < BINS; k++) {
      re[k] = er[k] * gain[k] * this.door;
      im[k] = ei[k] * gain[k] * this.door;
    }
    this.mirror();
    fft.run(re, im, true);
    for (let i = 0; i < HOP; i++) {
      out[i] = this.tail[i] + re[i] * window[i];
      this.tail[i] = re[HOP + i] * window[HOP + i];
    }
  }

  /** Ada orang bicara, bukan cuma sisa gema: jauh lebih keras dari sisa yang wajar untuk gema barusan. */
  private voiced(er: Wave, ei: Wave): boolean {
    let left = 1e-9;
    let gone = 1e-9;
    for (let k = 2; k < 80; k++) {
      left += er[k] * er[k] + ei[k] * ei[k];
      gone += this.wake[k];
    }
    this.peak = Math.max(gone, this.peak * 0.9925);
    const now = left / this.peak;
    this.sure += (now - this.sure) * 0.3;
    if (this.sounding && this.learned >= LEARN && now < VOICED.most) this.usual *= now > this.usual ? 1.01 : 0.99;
    if (this.sure > Math.min(VOICED.most, Math.max(VOICED.least, this.usual * VOICED.times))) this.hold = Math.min(HOLD, Math.max(this.hold, 0) + HOLD / 2);
    else this.hold--;
    return !this.sounding || (this.learned >= LEARN && this.hold > 0);
  }

  private mirror(): void {
    const { re, im } = this;
    im[0] = im[HOP] = 0;
    for (let k = 1; k < HOP; k++) {
      re[SIZE - k] = re[k];
      im[SIZE - k] = -im[k];
    }
  }
}
