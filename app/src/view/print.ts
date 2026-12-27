import { save, share, type Shared } from '../platform/share';

/** Cara menggambar satu kartu, dan nama berkasnya. */
export interface Job {
  file: string;
  paint(photo: HTMLCanvasElement): HTMLCanvasElement;
}

/** Kartu foto di layar akhir beserta tombol Bagikan dan Simpan-nya. Dipakai layar hasil dan papan juara. */
export class Print {
  /** Lembar bagikan sedang terbuka. */
  busy = false;
  private job: Job | null = null;
  private file: File | null = null;
  private readonly img: HTMLImageElement;
  private readonly shareButton: HTMLButtonElement;
  private readonly saveButton: HTMLButtonElement;
  private readonly status: HTMLElement;

  /** `text` menyusun tulisan yang ikut dibagikan, `sent` dipanggil setelah kartunya benar-benar dibagikan. */
  constructor(private readonly root: HTMLElement, private readonly text: () => string, private readonly sent: () => void) {
    this.img = root.querySelector('.card')!;
    this.shareButton = root.querySelector('.share')!;
    this.saveButton = root.querySelector('.save')!;
    this.status = root.querySelector('.share-status')!;
    this.shareButton.addEventListener('click', () => void this.share());
    this.saveButton.addEventListener('click', () => void this.save());
  }

  /** Siapkan kartu baru. Gambarnya menyusul lewat `picture`. */
  load(job: Job | null, alt = ''): void {
    this.job = job;
    this.file = null;
    if (this.img.src) URL.revokeObjectURL(this.img.src);
    this.img.removeAttribute('src');
    this.img.alt = alt;
    this.root.classList.remove('snapped');
    this.shareButton.textContent = 'Bagikan';
    this.saveButton.textContent = 'Simpan';
    this.saveButton.disabled = true;
    this.status.textContent = '';
  }

  /** Susun kartunya dari foto adegan, untuk layar dan untuk dibagikan. */
  picture(photo: HTMLCanvasElement): void {
    const { job } = this;
    if (!job) return;
    job.paint(photo).toBlob((blob) => {
      if (!blob || job !== this.job) return;
      this.file = new File([blob], `awas-ayam-${job.file}.png`, { type: 'image/png' });
      this.saveButton.disabled = false;
      this.img.src = URL.createObjectURL(blob);
    }, 'image/png');
  }

  /** Keluarkan kartunya begitu gambarnya siap. True sekali saja, saat kartunya baru muncul. */
  develop(): boolean {
    const { classList } = this.root;
    if (!this.file || classList.contains('snapped') || !this.img.complete) return false;
    classList.add('snapped');
    return true;
  }

  private async share(): Promise<void> {
    if (this.busy) return;
    const { job } = this;
    const text = this.text();
    const outcome = await this.wait(share(text, this.file));
    if (outcome === 'sent' || outcome === 'saved' || outcome === 'copied') this.sent();
    if (outcome === 'failed') prompt('Salin teks ini:', text);
    if (job !== this.job || (outcome !== 'copied' && outcome !== 'saved')) return;
    this.shareButton.textContent = outcome === 'saved' ? 'Tersimpan' : 'Tersalin';
    this.status.textContent = outcome === 'saved' ? 'Gambar kartu tersimpan di unduhan. Teks dan tautannya sudah tersalin.' : 'Hasil tersalin ke papan klip.';
  }

  private async save(): Promise<void> {
    const { job } = this;
    if (!this.file || this.busy) return;
    if ((await this.wait(save(this.file))) !== 'saved' || job !== this.job) return;
    this.saveButton.textContent = 'Tersimpan';
    this.status.textContent = 'Gambar kartu tersimpan di unduhan.';
  }

  private wait(work: Promise<Shared>): Promise<Shared> {
    this.busy = true;
    return work.finally(() => (this.busy = false));
  }
}
