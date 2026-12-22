import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      let displayMsg = 'ระบบพบข้อขัดข้องชั่วคราว กรุณารีโหลดหน้าเว็บอีกครั้ง';
      if (this.state.message.includes('permission-denied') || this.state.message.includes('Missing or insufficient permissions')) {
        displayMsg = 'ไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ กรุณาตรวจสอบบัญชีผู้ดูแลระบบแล้วลองใหม่อีกครั้ง';
      }

      return (
        <div className="min-h-screen bg-zinc-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-zinc-800 border border-zinc-700 rounded-xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-lg font-bold text-white">
              ไม่สามารถแสดงผลได้ชั่วคราว
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed">{displayMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>รีโหลดหน้าเว็บ</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
