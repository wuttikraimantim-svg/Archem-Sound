import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    let timer: number | undefined;

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOffline(true);
      setShowReconnected(false);
    };

    const handleOnline = () => {
      setIsOffline(false);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setShowReconnected(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setShowReconnected(false), 3500);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(timer);
    };
  }, []);

  if (!isOffline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full border-b px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
        isOffline
          ? 'bg-amber-950/90 border-amber-800/70 text-amber-200'
          : 'bg-emerald-950/90 border-emerald-800/70 text-emerald-200'
      }`}
    >
      {isOffline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>ออฟไลน์ชั่วคราว — แอปยังเปิดดูได้ ระบบจะเชื่อมต่อใหม่เมื่อกลับมาออนไลน์</span>
        </>
      ) : (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>กลับมาออนไลน์แล้ว ซิงก์ข้อมูลกับคลาวด์อัตโนมัติ</span>
        </>
      )}
    </div>
  );
};
