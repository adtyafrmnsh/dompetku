/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CookieConsentStatus = 'accepted' | 'declined';

const CONSENT_STORAGE_KEY = 'dompetku_cookie_consent';
const GA_SCRIPT_ID = 'dompetku-ga-script';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

function getMeasurementId(): string | undefined {
  const meta = import.meta as ImportMeta & {
    env?: Record<string, string | undefined>;
  };
  const id = meta.env?.VITE_GA_MEASUREMENT_ID?.trim();
  return id || undefined;
}

export function getCookieConsent(): CookieConsentStatus | null {
  try {
    const val = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'accepted' || val === 'declined') {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(status: CookieConsentStatus): void {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage quota errors
  }

  if (status === 'accepted') {
    enableGoogleAnalytics();
  } else {
    disableGoogleAnalytics();
  }
}

export function initAnalyticsIfConsented(): void {
  if (getCookieConsent() === 'accepted') {
    enableGoogleAnalytics();
  }
}

function ensureGtagQueue(): void {
  if (!window.dataLayer) {
    window.dataLayer = [];
  }
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

function clearAnalyticsCookies(): void {
  if (typeof document === 'undefined') return;
  const cookies = document.cookie.split(';');
  const hostname = window.location.hostname;
  const domains = [hostname, `.${hostname}`];

  for (const cookie of cookies) {
    const eqIdx = cookie.indexOf('=');
    const name = (eqIdx > -1 ? cookie.slice(0, eqIdx) : cookie).trim();
    if (name === '_ga' || name === '_gid' || name === '_gat' || name.startsWith('_ga_')) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
      for (const domain of domains) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${domain}`;
      }
    }
  }
}

export function enableGoogleAnalytics(): void {
  const measurementId = getMeasurementId();
  if (!measurementId || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  window[`ga-disable-${measurementId}`] = false;
  ensureGtagQueue();

  const existingScript = document.getElementById(GA_SCRIPT_ID);
  if (!existingScript) {
    const script = document.createElement('script');
    script.id = GA_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);

    window.gtag?.('js', new Date());
    window.gtag?.('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    window.gtag?.('config', measurementId, {
      anonymize_ip: true,
      send_page_view: true,
    });
  } else {
    window.gtag?.('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }
}

export function disableGoogleAnalytics(): void {
  const measurementId = getMeasurementId();
  if (typeof window === 'undefined') return;

  if (measurementId) {
    window[`ga-disable-${measurementId}`] = true;
  }

  if (window.gtag) {
    window.gtag('consent', 'update', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }

  clearAnalyticsCookies();
}

export function trackPageView(pagePath: string): void {
  const measurementId = getMeasurementId();
  if (
    !measurementId ||
    typeof window === 'undefined' ||
    getCookieConsent() !== 'accepted' ||
    !window.gtag
  ) {
    return;
  }

  window.gtag('event', 'page_view', {
    page_path: pagePath,
    page_title: `DompetKu - ${pagePath.replace('/', '') || 'login'}`,
  });
}
