/** Cara memasang game di layar utama. Null berarti sudah terpasang atau browser ini tidak bisa. */
export type Way = 'prompt' | 'ios' | 'ios-menu' | 'ios-side' | 'android' | 'inapp' | null;

/** Jendela pasang bawaan Chrome, Edge, dan sejenisnya. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Browser di dalam aplikasi lain tidak bisa memasang apa pun. */
const IN_APP = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|; wv\)/i;

/** iPad mengaku sebagai Mac, bedanya cuma layar sentuhnya. */
export const isIos = (ua: string, touchPoints: number): boolean => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);

export function wayFor(o: { ua: string; touchPoints: number; prompt: boolean; installed: boolean }): Way {
  if (o.installed) return null;
  if (o.prompt) return 'prompt';
  const ios = isIos(o.ua, o.touchPoints);
  const android = /Android/.test(o.ua);
  if (!ios && !android) return null;
  if (IN_APP.test(o.ua)) return 'inapp';
  if (!ios) return 'android';
  // Di Chrome dan sejenisnya, juga di iPad, tombol Bagikan ada di samping alamat.
  const safari = Number(/Version\/(\d+)/.exec(o.ua)?.[1] ?? 0);
  if (!safari || !/iPhone|iPod/.test(o.ua) || /CriOS|FxiOS|EdgiOS/.test(o.ua)) return 'ios-side';
  // Sejak iOS 26, Safari menyimpan Bagikan di dalam menu titik tiga.
  return safari >= 26 ? 'ios-menu' : 'ios';
}

export class Installer {
  onChange: () => void = () => {};
  private ready: InstallPrompt | null = null;
  private done = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

  constructor() {
    addEventListener('beforeinstallprompt', (e) => {
      // Tawarannya muncul lewat tombol sendiri, bukan pita bawaan browser.
      e.preventDefault();
      this.ready = e as InstallPrompt;
      this.onChange();
    });
    addEventListener('appinstalled', () => {
      this.done = true;
      this.ready = null;
      this.onChange();
    });
  }

  get way(): Way {
    return wayFor({ ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints, prompt: !!this.ready, installed: this.done });
  }

  /** Buka jendela pasang bawaan. Hanya bisa sekali per tawaran dari browser. */
  async ask(): Promise<void> {
    const { ready } = this;
    if (!ready) return;
    this.ready = null;
    await ready.prompt();
    await ready.userChoice;
    this.onChange();
  }
}
