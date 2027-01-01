/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { getUsers, saveUsers, setCurrentUser } from '../utils/storage';
import { User } from '../types';
import { Eye, EyeOff, Wallet, LogIn, ArrowLeft, Mail, CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  EmailAuthProvider,
  linkWithCredential,
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { auth, isPermissionDeniedError } from '../utils/firebase';
import { dbGetUserProfile, dbSaveUserProfile } from '../utils/firebaseStorage';

interface LoginViewProps {
  onLoginSuccess: (user: User) => void;
  onNavigateToRegister: () => void;
}

export default function LoginView({ onLoginSuccess, onNavigateToRegister }: LoginViewProps) {
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot Password states
  const [isResetMode, setIsResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');
  const [resetErrorMsg, setResetErrorMsg] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Google account password setup states
  const [pendingGoogleUser, setPendingGoogleUser] = useState<{
    fbUser: FirebaseUser;
    profile: User;
    cloudAllowed: boolean;
  } | null>(null);
  const [googlePassword, setGooglePassword] = useState('');
  const [googleConfirmPassword, setGoogleConfirmPassword] = useState('');
  const [showGooglePassword, setShowGooglePassword] = useState(false);
  const [showGoogleConfirmPassword, setShowGoogleConfirmPassword] = useState(false);
  const [googleSetupError, setGoogleSetupError] = useState('');
  const [googleSetupLoading, setGoogleSetupLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!usernameOrEmail.trim() || !password) {
      setErrorMsg('Semua kolom wajib diisi.');
      return;
    }

    const cleanInput = usernameOrEmail.trim().toLowerCase();

    // Check offline/guest fallback option
    if (cleanInput === 'demo') {
      if (password === 'demo123') {
        const demoUser: User = {
          id: 'demo',
          username: 'demo',
          email: 'demo@example.com',
          fullName: 'Adit Pratama',
          password: 'demo123',
          avatarBg: 'bg-emerald-500'
        };
        setCurrentUser(demoUser);
        onLoginSuccess(demoUser);
        return;
      } else {
        setErrorMsg('Sandi demo salah.');
        return;
      }
    }

    // Checking if there is a local user matching the input
    const allUsers = getUsers();
    const localUser = allUsers.find(u => 
      (u.email.toLowerCase() === cleanInput || u.username.toLowerCase() === cleanInput)
    );

    if (localUser && localUser.password === password) {
      // Direct local login match!
      setLoading(true);
      try {
        if (!localUser.id.startsWith('local_') && localUser.email.includes('@')) {
          await signInWithEmailAndPassword(auth, localUser.email, password);
        }
      } catch (err) {
        console.warn("Firebase credentials warning (safe to ignore for local/offline):", err);
      }
      
      setCurrentUser(localUser);
      onLoginSuccess(localUser);
      setLoading(false);
      return;
    }

    // If no local match, and input is not an email, we cannot proceed with Firebase
    if (!cleanInput.includes('@')) {
      setErrorMsg('Nama pengguna atau kata sandi salah (Gunakan email untuk akun cloud).');
      return;
    }

    setLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, cleanInput, password);
      const fbUser = userCredential.user;
      
      // Load user profile from firestore (never block authenticated login on cloud errors)
      let profile: User | null = null;
      let cloudAllowed = true;
      try {
        profile = await dbGetUserProfile(fbUser.uid);
      } catch (cloudErr) {
        cloudAllowed = false;
        if (!isPermissionDeniedError(cloudErr)) {
          console.warn("Firestore profile read failed after email login; using local fallback:", cloudErr);
        }
      }

      if (!profile) {
        const cachedLocal = getUsers().find(u => u.id === fbUser.uid);
        // Fallback schema if document doesn't exist or cloud read failed
        profile = cachedLocal || {
          id: fbUser.uid,
          username: (fbUser.email?.split('@')[0] || 'pengguna').slice(0, 64),
          email: (fbUser.email || '').slice(0, 128),
          fullName: (fbUser.displayName || 'Pengguna DompetKu').slice(0, 128),
          avatarBg: 'bg-emerald-500',
          password: password // cache password locally for robust offline login
        };
        if (cloudAllowed) {
          try {
            await dbSaveUserProfile(profile);
          } catch (saveErr) {
            cloudAllowed = false;
            if (!isPermissionDeniedError(saveErr)) {
              console.warn("Firestore profile save failed after email login; kept locally:", saveErr);
            }
          }
        }
      } else if (!profile.password) {
        // preserve password locally for subsequent offline matching
        profile.password = password;
      }

      // Sync to local list if not present
      const updatedUsers = getUsers();
      const existingIdx = updatedUsers.findIndex(u => u.id === profile!.id);
      if (existingIdx === -1) {
        updatedUsers.push({ ...profile, password });
      } else {
        updatedUsers[existingIdx] = { ...updatedUsers[existingIdx], ...profile, password };
      }
      saveUsers(updatedUsers);

      setCurrentUser(profile, !cloudAllowed);
      onLoginSuccess(profile);
    } catch (err: any) {
      console.error("Firebase login error:", err);
      let friendlyMessage = 'Gagal masuk. Pastikan email & sandi Anda benar.';
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        friendlyMessage = 'Kata sandi salah atau akun tidak sesuai.';
      } else if (err.code === 'auth/user-not-found') {
        friendlyMessage = 'Email tidak ditemukan. Mari buat akun baru.';
      } else if (err.code === 'auth/invalid-email') {
        friendlyMessage = 'Format email Anda salah.';
      }
      setErrorMsg(friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      // Required pop-up to support correct iframe domain boundaries
      const result = await signInWithPopup(auth, provider);
      const fbUser = result.user;

      // Once Google authentication succeeds, always let the user in —
      // even if Firestore read/write fails due to rules, network, or offline state.
      let profile: User | null = null;
      let cloudAllowed = true;
      try {
        profile = await dbGetUserProfile(fbUser.uid);
      } catch (cloudErr) {
        cloudAllowed = false;
        if (!isPermissionDeniedError(cloudErr)) {
          console.warn("Firestore profile read failed after Google sign-in; using local fallback:", cloudErr);
        }
      }

      if (!profile) {
        const cachedLocal = getUsers().find(u => u.id === fbUser.uid);
        const emailVal = (fbUser.email || '').slice(0, 128);
        profile = cachedLocal || {
          id: fbUser.uid,
          username: (emailVal.split('@')[0] || 'user_' + Math.random().toString(36).substring(2, 6)).slice(0, 64),
          email: emailVal,
          fullName: (fbUser.displayName || 'Pengguna Google').slice(0, 128),
          avatarBg: 'bg-emerald-500'
        };
        if (cloudAllowed) {
          try {
            await dbSaveUserProfile(profile);
          } catch (saveErr) {
            cloudAllowed = false;
            if (!isPermissionDeniedError(saveErr)) {
              console.warn("Firestore profile save failed after Google sign-in; kept locally:", saveErr);
            }
          }
        }
      }

      // Keep local user list in sync for offline reload support
      const updatedUsers = getUsers();
      const existingIdx = updatedUsers.findIndex(u => u.id === profile!.id);
      if (existingIdx === -1) {
        updatedUsers.push(profile);
      } else {
        updatedUsers[existingIdx] = { ...updatedUsers[existingIdx], ...profile };
      }
      saveUsers(updatedUsers);

      // Require Google users to set a password if no password provider is linked yet
      const hasPasswordProvider = fbUser.providerData.some(p => p.providerId === 'password');
      const hasLocalPassword = Boolean(updatedUsers.find(u => u.id === profile!.id)?.password);
      if (!hasPasswordProvider && !hasLocalPassword) {
        setGooglePassword('');
        setGoogleConfirmPassword('');
        setGoogleSetupError('');
        setPendingGoogleUser({ fbUser, profile, cloudAllowed });
        return;
      }

      setCurrentUser(profile, !cloudAllowed);
      onLoginSuccess(profile);
    } catch (err: any) {
      console.error("Google sign-in error:", err);
      const code = err?.code as string | undefined;
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg('Domain pratinjau ini belum diotorisasi di Firebase Google Sign-In. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup login Google diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Koneksi jaringan bermasalah saat menghubungi Google. Periksa internet Anda lalu coba lagi.');
      } else if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
        // User closed popup or triggered another popup — no alarming error needed
      } else {
        setErrorMsg(`Gagal masuk menggunakan Google${code ? ` (${code})` : ''}. Silakan coba lagi.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const openResetMode = () => {
    setErrorMsg('');
    setResetErrorMsg('');
    setResetSuccessMsg('');
    if (usernameOrEmail.trim().includes('@')) {
      setResetEmail(usernameOrEmail.trim());
    }
    setIsResetMode(true);
  };

  const closeResetMode = () => {
    setResetErrorMsg('');
    setResetSuccessMsg('');
    setIsResetMode(false);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErrorMsg('');
    setResetSuccessMsg('');

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setResetErrorMsg('Masukkan alamat email terlebih dahulu.');
      return;
    }

    if (!cleanEmail.includes('@')) {
      setResetErrorMsg('Format alamat email tidak valid.');
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSuccessMsg(
        `Link reset kata sandi telah dikirim ke ${cleanEmail}. Silakan periksa Kotak Masuk (atau folder Spam/Promosi) email Anda.`
      );
    } catch (err: any) {
      console.error("Password reset error:", err);
      const code = err?.code as string | undefined;
      if (code === 'auth/invalid-email') {
        setResetErrorMsg('Format alamat email tidak valid.');
      } else if (code === 'auth/user-not-found') {
        setResetErrorMsg('Email tersebut belum terdaftar di Firebase Authentication.');
      } else if (code === 'auth/missing-email') {
        setResetErrorMsg('Masukkan alamat email terlebih dahulu.');
      } else if (code === 'auth/too-many-requests') {
        setResetErrorMsg('Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi.');
      } else if (code === 'auth/network-request-failed') {
        setResetErrorMsg('Koneksi jaringan bermasalah. Periksa internet Anda lalu coba lagi.');
      } else if (code === 'auth/unauthorized-domain') {
        setResetErrorMsg('Domain ini belum diotorisasi di Firebase Console → Authentication → Settings → Authorized domains.');
      } else {
        setResetErrorMsg(`Gagal mengirim email reset kata sandi${code ? ` (${code})` : ''}. Silakan coba lagi.`);
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleCompleteGooglePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser) return;
    setGoogleSetupError('');

    if (!googlePassword || !googleConfirmPassword) {
      setGoogleSetupError('Kata sandi dan konfirmasi kata sandi wajib diisi.');
      return;
    }

    if (googlePassword.length < 6) {
      setGoogleSetupError('Kata sandi minimal terdiri dari 6 karakter.');
      return;
    }

    if (googlePassword !== googleConfirmPassword) {
      setGoogleSetupError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const { fbUser, profile, cloudAllowed } = pendingGoogleUser;
    const emailVal = (fbUser.email || profile.email || '').trim();
    if (!emailVal) {
      setGoogleSetupError('Email akun Google tidak ditemukan.');
      return;
    }

    setGoogleSetupLoading(true);
    try {
      const credential = EmailAuthProvider.credential(emailVal, googlePassword);
      try {
        await linkWithCredential(fbUser, credential);
      } catch (linkErr: any) {
        const code = linkErr?.code as string | undefined;
        if (code === 'auth/provider-already-linked') {
          // Already linked — safe to continue
        } else if (code === 'auth/weak-password') {
          setGoogleSetupError('Kata sandi terlalu lemah. Gunakan minimal 6 karakter.');
          return;
        } else if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
          setGoogleSetupError('Email ini sudah terhubung dengan kata sandi lain di Firebase.');
          return;
        } else if (code === 'auth/requires-recent-login') {
          setGoogleSetupError('Sesi Google perlu diperbarui. Klik batal lalu masuk dengan Google kembali.');
          return;
        } else if (code === 'auth/operation-not-allowed') {
          setGoogleSetupError('Metode Email/Password belum diaktifkan di Firebase Console → Authentication → Sign-in method.');
          return;
        } else if (code === 'auth/network-request-failed') {
          setGoogleSetupError('Koneksi jaringan bermasalah. Periksa internet Anda lalu coba lagi.');
          return;
        } else {
          setGoogleSetupError(`Gagal menyimpan kata sandi ke Firebase${code ? ` (${code})` : ''}. Silakan coba lagi.`);
          return;
        }
      }

      const finalProfile: User = {
        ...profile,
        email: emailVal,
        password: googlePassword,
      };

      const allUsers = getUsers();
      const idx = allUsers.findIndex(u => u.id === finalProfile.id);
      if (idx === -1) {
        allUsers.push(finalProfile);
      } else {
        allUsers[idx] = { ...allUsers[idx], ...finalProfile };
      }
      saveUsers(allUsers);

      setPendingGoogleUser(null);
      setCurrentUser(finalProfile, !cloudAllowed);
      onLoginSuccess(finalProfile);
    } finally {
      setGoogleSetupLoading(false);
    }
  };

  const handleCancelGooglePassword = async () => {
    setGoogleSetupError('');
    setGooglePassword('');
    setGoogleConfirmPassword('');
    setPendingGoogleUser(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.warn("Sign out cancel warning:", err);
    }
  };

  if (pendingGoogleUser) {
    const displayEmail = pendingGoogleUser.fbUser.email || pendingGoogleUser.profile.email;
    const displayName = pendingGoogleUser.fbUser.displayName || pendingGoogleUser.profile.fullName;
    const photoUrl = pendingGoogleUser.fbUser.photoURL;

    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50/50 dark:bg-slate-900 transition-colors duration-200 px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-6 bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-xl border border-gray-100/80 dark:border-slate-700">
          <div>
            <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md shadow-emerald-500/20">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-center text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Buat Kata Sandi Akun
            </h2>
            <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
              Akun Google Anda berhasil diverifikasi. Atur kata sandi agar akun ini juga terlindungi dan bisa masuk menggunakan email &amp; kata sandi.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900/50 border border-gray-100 dark:border-slate-700 flex items-center gap-3">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={displayName}
                className="h-10 w-10 rounded-full object-cover border border-gray-200 dark:border-slate-600 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-emerald-500 text-white font-bold flex items-center justify-center uppercase shrink-0">
                {(displayName || displayEmail || 'U').charAt(0)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{displayName}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{displayEmail}</p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
          </div>

          <form className="space-y-4" onSubmit={handleCompleteGooglePassword}>
            {googleSetupError && (
              <div
                className="bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 p-4 rounded-xl text-sm border border-rose-150/40 dark:border-rose-900/50"
                id="google-password-error"
              >
                {googleSetupError}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  id="google-setup-password"
                  type={showGooglePassword ? 'text' : 'password'}
                  required
                  disabled={googleSetupLoading}
                  className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 dark:border-slate-600 placeholder-gray-400 text-gray-900 dark:text-white bg-white dark:bg-slate-850 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm pr-10 transition-all shadow-sm"
                  placeholder="Minimal 6 karakter"
                  value={googlePassword}
                  onChange={(e) => setGooglePassword(e.target.value)}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  onClick={() => setShowGooglePassword(!showGooglePassword)}
                >
                  {showGooglePassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Konfirmasi Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="google-setup-confirm-password"
                  type={showGoogleConfirmPassword ? 'text' : 'password'}
                  required
                  disabled={googleSetupLoading}
                  className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 dark:border-slate-600 placeholder-gray-400 text-gray-900 dark:text-white bg-white dark:bg-slate-850 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm pr-10 transition-all shadow-sm"
                  placeholder="Ulangi kata sandi baru"
                  value={googleConfirmPassword}
                  onChange={(e) => setGoogleConfirmPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  onClick={() => setShowGoogleConfirmPassword(!showGoogleConfirmPassword)}
                >
                  {showGoogleConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              id="btn-save-google-password"
              type="submit"
              disabled={googleSetupLoading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors cursor-pointer shadow-md shadow-emerald-500/10 disabled:opacity-50"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              <span>{googleSetupLoading ? 'Menyimpan...' : 'Simpan Kata Sandi & Masuk'}</span>
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              id="btn-cancel-google-password"
              type="button"
              onClick={handleCancelGooglePassword}
              disabled={googleSetupLoading}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-rose-600 dark:text-gray-300 dark:hover:text-rose-400 transition cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Batal / Gunakan Akun Lain</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isResetMode) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50/50 dark:bg-slate-900 transition-colors duration-200 px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-6 bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-xl border border-gray-100/80 dark:border-slate-700">
          <div>
            <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md shadow-emerald-500/20">
              <KeyRound className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-center text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Lupa Kata Sandi
            </h2>
            <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
              Masukkan alamat email akun DompetKu Anda untuk menerima tautan reset kata sandi dari Firebase.
            </p>
          </div>

          <form className="space-y-5" onSubmit={handlePasswordReset}>
            {resetErrorMsg && (
              <div
                className="bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 p-4 rounded-xl text-sm border border-rose-150/40 dark:border-rose-900/50"
                id="reset-error"
              >
                {resetErrorMsg}
              </div>
            )}

            {resetSuccessMsg && (
              <div
                className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 p-4 rounded-xl text-sm border border-emerald-200/70 dark:border-emerald-900/50 space-y-1.5"
                id="reset-success"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{resetSuccessMsg}</span>
                </div>
                <p className="text-xs text-emerald-600/90 dark:text-emerald-400/90 pl-7">
                  Jika akun Anda dibuat dengan Google, silakan kembali dan gunakan tombol <strong>Masuk dengan Google</strong>.
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Alamat Email Terdaftar
              </label>
              <div className="relative">
                <input
                  id="reset-email"
                  type="email"
                  required
                  disabled={resetLoading}
                  className="appearance-none rounded-xl relative block w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-slate-600 placeholder-gray-400 text-gray-900 dark:text-white bg-white dark:bg-slate-850 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm transition-all shadow-sm"
                  placeholder="nama@email.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                />
                <Mail className="h-5 w-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <button
              id="btn-send-reset"
              type="submit"
              disabled={resetLoading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors cursor-pointer shadow-md shadow-emerald-500/10 disabled:opacity-50"
            >
              <Mail className="h-4.5 w-4.5" />
              <span>{resetLoading ? 'Mengirim Link...' : 'Kirim Link Reset Password'}</span>
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              id="btn-back-to-login"
              type="button"
              onClick={closeResetMode}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-emerald-600 dark:text-gray-300 dark:hover:text-emerald-400 transition cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Halaman Masuk</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50/50 dark:bg-slate-900 transition-colors duration-200 px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-xl border border-gray-100/80 dark:border-slate-700">
        <div>
          <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-xl bg-emerald-500 text-white animate-bounce">
            <Wallet className="h-6 w-6" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            DompetKu
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
            Mulai simpan transaksi keuangan Anda dengan aman di Dompetku
          </p>
        </div>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          {errorMsg && (
            <div className="bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 p-4 rounded-xl text-sm border border-rose-150/40 dark:border-rose-900/50 flex items-center gap-2 animate-pulse" id="login-error">
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-4 rounded-md">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Alamat Email
              </label>
              <input
                id="login-username"
                type="text"
                required
                disabled={loading}
                className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 dark:border-slate-600 placeholder-gray-400 text-gray-900 dark:text-white bg-white dark:bg-slate-850 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm transition-all shadow-sm"
                placeholder="nama@email.com"
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Kata Sandi
                </label>
                <button
                  id="link-forgot-password"
                  type="button"
                  onClick={openResetMode}
                  disabled={loading}
                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 hover:underline focus:outline-none transition cursor-pointer disabled:opacity-50"
                >
                  Lupa kata sandi?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={loading}
                  className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 dark:border-slate-600 placeholder-gray-400 text-gray-900 dark:text-white bg-white dark:bg-slate-850 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm pr-10 transition-all shadow-sm"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <button
              id="btn-login"
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors cursor-pointer shadow-md shadow-emerald-500/10 disabled:opacity-50"
            >
              <span className="absolute left-0 inset-y-0 flex items-center pl-3">
                <LogIn className="h-5 w-5 text-emerald-300 group-hover:text-emerald-250" aria-hidden="true" />
              </span>
              {loading ? 'Menghubungkan...' : 'Masuk ke Akun'}
            </button>
          </div>
        </form>

        <div className="relative my-4 flex items-center">
          <div className="flex-grow border-t border-gray-200 dark:border-slate-700"></div>
          <span className="mx-4 text-xs text-gray-400 uppercase font-bold tracking-wider">Atau</span>
          <div className="flex-grow border-t border-gray-200 dark:border-slate-700"></div>
        </div>

        {/* Google sign-in integration */}
        <button
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2.5 py-3 border border-gray-250 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-750/70 rounded-xl text-sm font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-800 transition cursor-pointer disabled:opacity-50"
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" width="24" height="24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
          </svg>
          <span>Masuk dengan Google</span>
        </button>

        <div className="text-center pt-2">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Belum memiliki data kas di awan?{' '}
            <button
              id="link-register"
              onClick={onNavigateToRegister}
              className="font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 focus:outline-none underline transition cursor-pointer"
            >
              Daftar Sekarang
            </button>
          </p>
        </div>


      </div>
    </div>
  );
}

