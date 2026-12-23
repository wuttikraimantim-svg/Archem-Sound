import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstallNative, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstallNative && !isIOS) return null;

  const handleClick = async () => {
    if (canInstallNative) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="ติดตั้งแอป TempoCast บนหน้าจอหลัก"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 rounded-lg transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden lg:inline">ติดตั้งแอป</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="วิธีติดตั้งแอปบน iPhone หรือ iPad"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-zinc-900 border border-zinc-700 p-5 text-zinc-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">ติดตั้ง TempoCast บนหน้าจอหลัก</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  สำหรับ iPhone / iPad (เปิดผ่าน Safari)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs text-zinc-200">
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[11px] font-mono shrink-0">
                  1
                </span>
                <span className="inline-flex items-center gap-1 flex-wrap">
                  แตะปุ่มแชร์ <Share className="w-3.5 h-3.5 text-rose-400 inline" /> ด้านล่างของ Safari
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[11px] font-mono shrink-0">
                  2
                </span>
                <span>เลื่อนหาแล้วเลือก “เพิ่มไปยังหน้าจอโฮม”</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[11px] font-mono shrink-0">
                  3
                </span>
                <span>แตะ “เพิ่ม” เพื่อเปิดใช้งานแบบเต็มจอเหมือนแอปจริง</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
};
