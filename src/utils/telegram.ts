declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        initDataUnsafe: {
          user?: {
            id: number;
            first_name: string;
            last_name?: string;
            username?: string;
            photo_url?: string;
          };
          start_param?: string;
        };
        ready: () => void;
        expand: () => void;
        close: () => void;
        openInvoice: (url: string, callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void) => void;
        openTelegramLink: (url: string) => void;
        openLink: (url: string) => void;
        HapticFeedback?: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
          selectionChanged: () => void;
        };
        themeParams?: {
          bg_color?: string;
          text_color?: string;
          hint_color?: string;
          button_color?: string;
          button_text_color?: string;
          secondary_bg_color?: string;
        };
        colorScheme?: 'light' | 'dark';
        isExpanded?: boolean;
      };
    };
  }
}

export const tg = {
  get webApp() {
    return typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
  },

  isInsideTelegram(): boolean {
    return Boolean(this.webApp && this.webApp.initData);
  },

  ready() {
    try {
      this.webApp?.ready();
      this.webApp?.expand();
    } catch (e) {
      console.warn('Telegram WebApp ready failed', e);
    }
  },

  haptic: {
    impact(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'medium') {
      try {
        if (window.Telegram?.WebApp?.HapticFeedback) {
          window.Telegram.WebApp.HapticFeedback.impactOccurred(style);
        } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(30);
        }
      } catch (e) {
        // Safe ignore
      }
    },
    notification(type: 'error' | 'success' | 'warning') {
      try {
        if (window.Telegram?.WebApp?.HapticFeedback) {
          window.Telegram.WebApp.HapticFeedback.notificationOccurred(type);
        } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([40, 60, 40]);
        }
      } catch (e) {
        // Safe ignore
      }
    },
    selection() {
      try {
        if (window.Telegram?.WebApp?.HapticFeedback) {
          window.Telegram.WebApp.HapticFeedback.selectionChanged();
        }
      } catch (e) {
        // Safe ignore
      }
    },
  },

  openInvoice(invoiceLink: string): Promise<'paid' | 'cancelled' | 'failed' | 'pending'> {
    return new Promise((resolve) => {
      if (this.webApp?.openInvoice) {
        this.webApp.openInvoice(invoiceLink, (status) => {
          resolve(status);
        });
      } else {
        // If testing outside Telegram app, simulate prompt
        const simulated = window.confirm(
          `[Имитация оплаты Telegram Stars]\nСсылка на инвойс: ${invoiceLink}\n\nПодтвердить оплату за Stars?`
        );
        resolve(simulated ? 'paid' : 'cancelled');
      }
    });
  },

  shareInvite(url: string, text: string) {
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    if (this.webApp?.openTelegramLink) {
      this.webApp.openTelegramLink(tgUrl);
    } else {
      window.open(tgUrl, '_blank');
    }
  },
};
