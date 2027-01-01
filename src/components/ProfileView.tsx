/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { User } from '../types';
import { getUsers, saveUsers, setCurrentUser, saveUserAvatarPhoto } from '../utils/storage';
import { User as UserIcon, Mail, Shield, CheckCircle2, AlertCircle, LogOut, Camera, Trash2, Upload } from 'lucide-react';

interface ProfileViewProps {
  user: User;
  onProfileUpdate: (updatedUser: User) => void;
  onLogout: () => void;
}

export default function ProfileView({ user, onProfileUpdate, onLogout }: ProfileViewProps) {
  // Profil States
  const [fullName, setFullName] = useState(user.fullName || '');
  const [email, setEmail] = useState(user.email || '');
  const [avatarBg, setAvatarBg] = useState(user.avatarBg || 'bg-emerald-500');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(user.avatarUrl);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarUrl(user.avatarUrl);
    setAvatarImgError(false);
  }, [user.avatarUrl]);

  // Password States
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Alerts
  const [profileMsg, setProfileMsg] = useState({ text: '', type: '' });
  const [passwordMsg, setPasswordMsg] = useState({ text: '', type: '' });

  const avatarOptions = [
    'bg-emerald-500',
    'bg-teal-500',
    'bg-sky-500',
    'bg-blue-500',
    'bg-indigo-500',
    'bg-purple-500',
    'bg-amber-500',
    'bg-rose-500',
    'bg-slate-800'
  ];

  // Resize & center-crop uploaded image to a crisp 256x256 JPEG data URL
  const processImageFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Gagal memproses gambar di browser.'));
            return;
          }
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setProfileMsg({ text: 'Pilih file gambar yang valid (JPG, PNG, WebP).', type: 'error' });
      return;
    }

    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setProfileMsg({ text: 'Ukuran file maksimal 5 MB.', type: 'error' });
      return;
    }

    setUploadingPhoto(true);
    setProfileMsg({ text: '', type: '' });

    try {
      const dataUrl = await processImageFile(file);
      const saved = saveUserAvatarPhoto(user.id, dataUrl);
      if (!saved) {
        setProfileMsg({ text: 'Penyimpanan penuh. Gagal menyimpan foto profil.', type: 'error' });
        return;
      }
      setAvatarUrl(dataUrl);
      setAvatarImgError(false);

      const updatedUser: User = {
        ...user,
        fullName: fullName.trim() || user.fullName,
        email: email.trim() || user.email,
        avatarBg,
        avatarUrl: dataUrl,
      };
      onProfileUpdate(updatedUser);
      setProfileMsg({ text: 'Foto profil berhasil diperbarui!', type: 'success' });
      setTimeout(() => setProfileMsg({ text: '', type: '' }), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memproses foto profil.';
      setProfileMsg({ text: message, type: 'error' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    saveUserAvatarPhoto(user.id, null);
    setAvatarUrl(undefined);
    setAvatarImgError(false);
    const updatedUser: User = {
      ...user,
      fullName: fullName.trim() || user.fullName,
      email: email.trim() || user.email,
      avatarBg,
      avatarUrl: undefined,
    };
    onProfileUpdate(updatedUser);
    setProfileMsg({ text: 'Foto profil dihapus. Kembali ke avatar inisial.', type: 'success' });
    setTimeout(() => setProfileMsg({ text: '', type: '' }), 3000);
  };

  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg({ text: '', type: '' });

    if (!fullName.trim() || !email.trim()) {
      setProfileMsg({ text: 'Nama dan Email tidak boleh kosong.', type: 'error' });
      return;
    }

    const allUsers = getUsers();
    
    // Check duplicate email (excluding oneself)
    const emailExists = allUsers.some(
      u => u.email && u.id !== user.id && u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (emailExists) {
      setProfileMsg({ text: 'Email sudah digunakan oleh akun lain.', type: 'error' });
      return;
    }

    const existingIdx = allUsers.findIndex(u => u.id === user.id);
    const baseUser = existingIdx >= 0 ? allUsers[existingIdx] : user;
    const nextUserForList: User = {
      ...baseUser,
      fullName: fullName.trim(),
      email: email.trim(),
      avatarBg: avatarBg,
    };

    if (existingIdx >= 0) {
      allUsers[existingIdx] = nextUserForList;
    } else {
      allUsers.push(nextUserForList);
    }
    saveUsers(allUsers);

    const nextUserWithAvatar: User = {
      ...nextUserForList,
      avatarUrl,
    };
    setCurrentUser(nextUserWithAvatar);
    onProfileUpdate(nextUserWithAvatar);

    setProfileMsg({ text: 'Profil berhasil diperbarui!', type: 'success' });
    setTimeout(() => setProfileMsg({ text: '', type: '' }), 3000);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg({ text: '', type: '' });

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setPasswordMsg({ text: 'Semua kolom sandi harus diisi.', type: 'error' });
      return;
    }

    // Get current secure user full object
    const allUsers = getUsers();
    const dbUserIndex = allUsers.findIndex(
      u => u.id === user.id
    );

    if (dbUserIndex === -1) {
      setPasswordMsg({ text: 'Kesalahan sistem: Akun tidak ditemukan.', type: 'error' });
      return;
    }

    const dbUser = allUsers[dbUserIndex];

    if (dbUser.password !== currentPassword) {
      setPasswordMsg({ text: 'Kata sandi saat ini tidak cocok/salah.', type: 'error' });
      return;
    }

    if (newPassword.length < 6) {
      setPasswordMsg({ text: 'Kata sandi baru minimal mempunyai panjang 6 karakter.', type: 'error' });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordMsg({ text: 'Konfirmasi kata sandi baru tidak cocok.', type: 'error' });
      return;
    }

    // Save
    allUsers[dbUserIndex].password = newPassword;
    saveUsers(allUsers);
    setCurrentUser(allUsers[dbUserIndex]);

    setPasswordMsg({ text: 'Kata sandi berhasil diubah!', type: 'success' });
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setTimeout(() => setPasswordMsg({ text: '', type: '' }), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-gray-100 dark:border-slate-700 transition-colors">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <UserIcon className="h-6 w-6 text-emerald-500" />
          Profil & Pengaturan Pengguna
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Atur kredensial akun, ganti foto/warna visual profil, dan ubah sandi masuk.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Card: Avatar Select & General Profile Info */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-6 shadow-xs transition-colors space-y-6">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white pb-3 border-b border-gray-50 dark:border-slate-720 flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-emerald-500" />
            Detail Akun Utama
          </h2>

          <form onSubmit={handleUpdateProfile} className="space-y-4">
            {profileMsg.text && (
              <div className={`p-4 rounded-xl text-sm border flex items-center gap-2 ${
                profileMsg.type === 'success' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-990/40' 
                  : 'bg-rose-50 dark:bg-rose-950/25 text-rose-600 dark:text-rose-455 border-rose-100 dark:border-rose-900/50'
              }`}>
                {profileMsg.type === 'success' ? <CheckCircle2 className="h-4.5 w-4.5 shrink-0" /> : <AlertCircle className="h-4.5 w-4.5 shrink-0" />}
                <span>{profileMsg.text}</span>
              </div>
            )}

            {/* Custom Interactive Avatar upload & color selection */}
            <div className="flex flex-col items-center justify-center bg-gray-50 dark:bg-slate-900/50 p-5 rounded-xl gap-3 border border-gray-100 dark:border-slate-700">
              <div className="relative group">
                {avatarUrl && !avatarImgError ? (
                  <img
                    src={avatarUrl}
                    alt={fullName || user.username}
                    onError={() => setAvatarImgError(true)}
                    className="h-24 w-24 rounded-full object-cover shadow-md border-2 border-white dark:border-slate-700"
                  />
                ) : (
                  <div className={`h-24 w-24 rounded-full font-bold text-3xl flex items-center justify-center text-white select-none uppercase shadow-md border-2 border-white dark:border-slate-700 ${avatarBg}`}>
                    {fullName ? fullName.charAt(0) : user.username.charAt(0)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="absolute bottom-0 right-0 h-8 w-8 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-slate-800 transition cursor-pointer disabled:opacity-50"
                  title="Upload Foto Profil"
                  aria-label="Upload Foto Profil"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>

              <input
                ref={fileInputRef}
                id="profile-photo-input"
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  id="btn-upload-photo"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingPhoto ? 'Memproses...' : avatarUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    id="btn-remove-photo"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Foto</span>
                  </button>
                )}
              </div>

              <span className="text-[11px] text-gray-400 dark:text-gray-500 text-center">
                JPG, PNG, atau WebP (maks. 5 MB). Otomatis tampil di pojok kiri atas.
              </span>

              <div className="w-full border-t border-gray-200/70 dark:border-slate-700/70 pt-3 flex flex-col items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                  Warna Latar Avatar Inisial:
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {avatarOptions.map(bg => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setAvatarBg(bg)}
                      className={`h-6.5 w-6.5 rounded-full border-2 cursor-pointer transition-all ${bg} ${avatarBg === bg ? 'border-emerald-500 scale-115 ring-2 ring-emerald-500/25' : 'border-transparent hover:scale-105'}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Username / Akun (Tidak dapat diubah)
              </label>
              <input
                type="text"
                disabled
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-sm bg-gray-50 dark:bg-slate-850 text-gray-500 dark:text-gray-450 cursor-not-allowed"
                value={`@${user.username}`}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nama Lengkap
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-650 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Alamat Email
              </label>
              <div className="relative">
                <input
                  id="profile-email"
                  type="email"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-650 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-550"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Mail className="h-5 w-5 text-gray-450 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <button
              id="btn-update-profile"
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-550 text-white font-bold text-sm rounded-xl transition cursor-pointer"
            >
              Simpan Profil Baru
            </button>
          </form>
        </div>

        {/* Right Card: Change password */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-6 shadow-xs transition-colors space-y-6">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white pb-3 border-b border-gray-50 dark:border-slate-720 flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-500" />
            Keamanan Akun (Ganti Sandi)
          </h2>

          <form onSubmit={handleChangePassword} className="space-y-4">
            {passwordMsg.text && (
              <div className={`p-4 rounded-xl text-sm border flex items-center gap-2 ${
                passwordMsg.type === 'success' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-990/40' 
                  : 'bg-rose-50 dark:bg-rose-950/25 text-rose-600 dark:text-rose-455 border-rose-100 dark:border-rose-900/50'
              }`}>
                {passwordMsg.type === 'success' ? <CheckCircle2 className="h-4.5 w-4.5 shrink-0" /> : <AlertCircle className="h-4.5 w-4.5 shrink-0" />}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Kata Sandi saat Ini
              </label>
              <input
                id="profile-current-password"
                type="password"
                required
                placeholder="Password Sekarang"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-650 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Kata Sandi Baru
              </label>
              <input
                id="profile-new-password"
                type="password"
                required
                placeholder="Sandi baru (min. 6 karakter)"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-650 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                id="profile-confirm-new-password"
                type="password"
                required
                placeholder="Konfirmasi password baru"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-650 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
              />
            </div>

            <button
              id="btn-change-password"
              type="submit"
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl transition cursor-pointer"
            >
              Ubah Sandi Selesai
            </button>
          </form>

          {/* Quick logout block below change password for accessibility */}
          <div className="pt-6 border-t border-gray-100 dark:border-slate-700">
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 p-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 font-bold text-sm rounded-xl transition cursor-pointer"
            >
              <LogOut className="h-5 w-5" />
              Diluar Sesi / Ganti Akun Lain
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
