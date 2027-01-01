/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export default function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide completely when already running as an installed app
  if (isInstalled) {
    return null;
  }

  // Android / Chromium install flow
  if (isInstallable) {
    return (
      <button
        type="button"
        id="btn-install-pwa"
        onClick={install}
        className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-900/60 transition cursor-pointer"
      >
        <Download className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  // iOS Safari guided install flow (WebKit does not support beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          id="btn-install-ios"
          onClick={() => setShowIOSGuide(true)}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-900/60 transition cursor-pointer"
        >
          <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Pasang di iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/apple-touch-icon.png"
                    alt="DompetKu"
                    className="h-10 w-10 rounded-xl shadow-sm"
                  />
                  <div>
                    <h3
                      id="ios-install-title"
                      className="text-base font-bold text-gray-900 dark:text-white"
                    >
                      Pasang DompetKu
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Untuk iPhone &amp; iPad (Safari)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:text-gray-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  aria-label="Tutup panduan instalasi"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-gray-700 dark:text-gray-200">
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Share className="h-4 w-4" />
                  </span>
                  <span>
                    Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <PlusSquare className="h-4 w-4" />
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> (Add to Home Screen).
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
