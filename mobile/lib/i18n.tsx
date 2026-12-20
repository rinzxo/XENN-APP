import React, { createContext, useContext, useEffect, useState } from 'react';
import { getStoredLang, setStoredLang } from './storage';

export type Lang = 'id' | 'en';

const STRINGS = {
  id: {
    tabCatalog: 'Katalog',
    tabLibrary: 'Library',
    tabProfile: 'Profil',
    searchPlaceholder: 'Cari produk...',
    inStock: 'Stok',
    outOfStock: 'Habis',
    buy: 'Beli',
    buyNow: 'Beli Sekarang',
    quantity: 'Jumlah',
    paymentMethod: 'Metode Pembayaran',
    payQris: 'QRIS',
    payBalance: 'Saldo',
    total: 'Total',
    plansTitle: 'Paket Langganan',
    claimTrial: 'Klaim Trial',
    loginRequired: 'Masuk atau buat profil dulu untuk melanjutkan.',
    emptyLibrary: 'Belum ada pesanan di Library.',
    emptyCatalog: 'Produk belum tersedia.',
    copied: 'Disalin ke clipboard',
    checkStatus: 'Cek Status Pembayaran',
    openQrisLink: 'Buka Link QRIS',
    paidSuccess: 'Pembayaran berhasil! Pesanan sudah masuk ke Library.',
    orderExpired: 'Pesanan kedaluwarsa atau dibatalkan.',
    signIn: 'Masuk',
    signUp: 'Daftar',
    guest: 'Tamu',
    recover: 'Pulihkan',
    logout: 'Keluar',
    language: 'Bahasa',
    balance: 'Saldo',
    membership: 'Langganan',
    active: 'Aktif',
    inactive: 'Belum aktif',
    trialActive: 'Trial Aktif',
    shareTxt: 'Bagikan / Simpan .txt',
    pushEnable: 'Aktifkan Notifikasi Restock',
    pushEnabled: 'Notifikasi restock aktif',
  },
  en: {
    tabCatalog: 'Catalog',
    tabLibrary: 'Library',
    tabProfile: 'Profile',
    searchPlaceholder: 'Search products...',
    inStock: 'Stock',
    outOfStock: 'Out of stock',
    buy: 'Buy',
    buyNow: 'Buy Now',
    quantity: 'Quantity',
    paymentMethod: 'Payment Method',
    payQris: 'QRIS',
    payBalance: 'Balance',
    total: 'Total',
    plansTitle: 'Subscription Plans',
    claimTrial: 'Claim Trial',
    loginRequired: 'Sign in or create a guest profile first.',
    emptyLibrary: 'No orders in your Library yet.',
    emptyCatalog: 'No products available.',
    copied: 'Copied to clipboard',
    checkStatus: 'Check Payment Status',
    openQrisLink: 'Open QRIS Link',
    paidSuccess: 'Payment confirmed! Your order is now in Library.',
    orderExpired: 'Order expired or failed.',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    guest: 'Guest',
    recover: 'Recover',
    logout: 'Sign Out',
    language: 'Language',
    balance: 'Balance',
    membership: 'Membership',
    active: 'Active',
    inactive: 'Inactive',
    trialActive: 'Trial Active',
    shareTxt: 'Share / Save .txt',
    pushEnable: 'Enable Restock Notifications',
    pushEnabled: 'Restock notifications enabled',
  },
} as const;

export type StringKey = keyof typeof STRINGS.id;

type I18nCtx = {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (key: StringKey) => string;
};

const Ctx = createContext<I18nCtx>({
  lang: 'id',
  setLang: () => {},
  t: (k) => STRINGS.id[k],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('id');

  useEffect(() => {
    getStoredLang().then(setLangState);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    void setStoredLang(next);
  };

  const t = (key: StringKey) => STRINGS[lang][key];

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}

