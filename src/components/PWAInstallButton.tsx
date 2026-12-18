import React, { useEffect, useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || !canInstall) return null;

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'ios' || (isIOS && res === 'unavailable')) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
        title="Pasang sebagai Aplikasi HP (PWA)"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="royal-card max-w-sm w-full rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-royal text-base text-amber-400 font-bold">Pasang di iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-sm text-slate-200 space-y-2 list-decimal list-inside">
              <li>
                Ketuk tombol <span className="inline-flex items-center gap-1 text-amber-300 font-semibold"><Share className="w-3.5 h-3.5" /> Bagikan (Share)</span> di bar Safari.
              </li>
              <li>Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.</li>
              <li>Ketuk <strong>Tambah</strong> untuk membuka game layar penuh.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full royal-gold-btn py-2 rounded-xl font-bold text-sm"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="bg-rose-950 border-b border-rose-500/40 text-rose-200 px-4 py-1.5 text-xs flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 text-rose-400" />
      <span>Koneksi internet terputus. Fitur mabar online membutuhkan koneksi aktif.</span>
    </div>
  );
};
