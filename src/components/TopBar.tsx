import React from 'react';
import { Library, LogOut, Power, Radio, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { NavTab } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'live', label: 'หน้าจอหลัก', icon: Radio },
  { id: 'library', label: 'คลังเพลง', icon: Library },
  { id: 'admin', label: 'แดชบอร์ดผู้ดูแล', icon: SlidersHorizontal },
];

export const TopBar: React.FC<TopBarProps> = ({ activeTab, onTabChange }) => {
  const { stationConfig, now, isOnAir, systemActive, toggleSystem, user, isAdmin, signOutAdmin } =
    useStation();

  const timeStr = now.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return (
    <header className="sticky top-0 z-30 bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand + Live Status */}
        <button
          type="button"
          onClick={() => onTabChange('live')}
          className="flex items-center gap-3 text-left shrink-0"
        >
          <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 text-white flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4 text-rose-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-zinc-100 tracking-tight truncate max-w-[160px] sm:max-w-[200px]">
                {stationConfig.stationName}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase ${
                  isOnAir
                    ? 'text-rose-400'
                    : systemActive
                      ? 'text-emerald-400'
                      : 'text-zinc-500'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOnAir
                      ? 'bg-rose-500 animate-pulse'
                      : systemActive
                        ? 'bg-emerald-400'
                        : 'bg-zinc-600'
                  }`}
                />
                {isOnAir ? 'ON AIR' : systemActive ? 'READY' : 'OFF'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 hidden sm:block">
              Scheduled Broadcast & Live Song Requests
            </div>
          </div>
        </button>

        {/* Primary Tabs */}
        <nav className="hidden md:flex items-center gap-1" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Install App, System Power (Admin-only toggle), Studio Clock & Admin Session */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          {isAdmin ? (
            <button
              type="button"
              onClick={toggleSystem}
              title={
                systemActive
                  ? 'ระบบเปิดใช้งานตลอดเวลา — กดเพื่อปิดการใช้งานระบบ (เฉพาะ Admin)'
                  : 'ระบบปิดอยู่ — กดเพื่อเปิดใช้งานระบบอัตโนมัติ (เฉพาะ Admin)'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                systemActive
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700 hover:text-white'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{systemActive ? 'ระบบเปิดอยู่' : 'เปิดระบบ'}</span>
            </button>
          ) : (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                systemActive
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  systemActive ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                }`}
              />
              <span>{systemActive ? 'เปิดอัตโนมัติ' : 'ปิดโดยผู้ดูแล'}</span>
            </span>
          )}

          <div className="hidden sm:flex flex-col items-end">
            <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100 leading-none">
              {timeStr}
            </span>
            <span className="text-[10px] text-zinc-400 mt-0.5">เวลาสถานี (สด)</span>
          </div>

          {user && isAdmin ? (
            <div className="flex items-center gap-2 pl-2.5 border-l border-zinc-800">
              <span className="hidden lg:inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </span>
              <button
                type="button"
                onClick={() => void signOutAdmin()}
                title="ออกจากระบบผู้ดูแล"
                className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onTabChange('admin')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Tab Bar */}
      <div className="md:hidden border-t border-zinc-800 px-2 py-1.5 flex items-center justify-around gap-1 bg-zinc-900">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg whitespace-nowrap ${
                active ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
