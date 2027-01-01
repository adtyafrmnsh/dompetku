/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import {
  getCookieConsent,
  setCookieConsent,
  CookieConsentStatus,
} from '../utils/analytics';

interface CookieConsentBannerProps {
  onConsentChange?: (status: CookieConsentStatus) => void;
}

export default function CookieConsentBanner({ onConsentChange }: CookieConsentBannerProps) {
  const [visible, setVisible] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  useEffect(() => {
    const saved = getCookieConsent();
    if (!saved) {
      setVisible(true);
    }
  }, []);

  const handleDecision = (status: CookieConsentStatus) => {
    setCookieConsent(status);
    setVisible(false);
    setShowPrivacyModal(false);
    onConsentChange?.(status);
  };

  if (!visible && !showPrivacyModal) {
    return null;
  }

  return (
    <>
      {/* Cookie Consent Banner */}
      {visible && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Persetujuan cookie Google Analytics"
          id="cookie-consent-banner"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-50 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto w-full max-w-2xl bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-gray-200/80 dark:border-slate-700 rounded-2xl shadow-xl shadow-slate-900/10 dark:shadow-black/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                <Cookie className="h-4.5 w-4.5" />
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-200 leading-relaxed">
                Bolehkah kami memakai cookie Google Analytics untuk menghitung kunjungan? Layanan tetap berfungsi penuh bila Anda menolak.{' '}
                <button
                  type="button"
                  id="btn-open-privacy-policy"
                  onClick={() => setShowPrivacyModal(true)}
                  className="font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 dark:hover:text-emerald-300 underline underline-offset-2 focus:outline-none cursor-pointer transition"
                >
                  Kebijakan Privasi
                </button>
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 sm:pl-2 justify-end">
              <button
                type="button"
                id="btn-cookie-decline"
                onClick={() => handleDecision('declined')}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 hover:bg-gray-200 dark:bg-slate-700 dark:hover:bg-slate-600 border border-gray-200/70 dark:border-slate-600 transition cursor-pointer"
              >
                Tolak
              </button>
              <button
                type="button"
                id="btn-cookie-accept"
                onClick={() => handleDecision('accepted')}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm shadow-emerald-600/20 transition cursor-pointer"
              >
                Setuju
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Privacy Policy Modal */}
      {showPrivacyModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-policy-title"
          id="privacy-policy-modal"
          onClick={() => setShowPrivacyModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-slate-700">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2
                  id="privacy-policy-title"
                  className="text-lg font-bold text-gray-900 dark:text-white"
                >
                  Kebijakan Privasi DompetKu
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:text-gray-200 dark:hover:bg-slate-700 transition cursor-pointer"
                aria-label="Tutup Kebijakan Privasi"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4 text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-h-[65vh] overflow-y-auto">
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                  1. Cookie Google Analytics (Opsional)
                </h3>
                <p>
                  Dengan persetujuan Anda, DompetKu menggunakan cookie Google Analytics hanya untuk menghitung jumlah kunjungan halaman secara agregat dan membantu meningkatkan kualitas layanan. Cookie ini tidak akan aktif jika Anda menekan <strong>Tolak</strong>.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                  2. Perlindungan Data Keuangan
                </h3>
                <p>
                  Catatan pendapatan, pengeluaran, target tabungan, nama, alamat email, kata sandi, dan foto profil Anda <strong>tidak pernah</strong> dikirim ke Google Analytics.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                  3. Penyimpanan Lokal Penting
                </h3>
                <p>
                  Aplikasi tetap menggunakan penyimpanan lokal browser (<code>localStorage</code>) untuk menjaga sesi login, preferensi tema gelap/terang, foto profil, dan pilihan cookie Anda agar layanan tetap berfungsi penuh meski cookie analitik ditolak.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 dark:bg-slate-900/50 border-t border-gray-100 dark:border-slate-700 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleDecision('declined')}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-600 transition cursor-pointer"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => handleDecision('accepted')}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition cursor-pointer"
              >
                Setuju
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
