import React, { useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { BroadcastQueuePanel } from './components/BroadcastQueuePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibraryView } from './components/LibraryView';
import { LiveRequestChat } from './components/LiveRequestChat';
import { MiniPreviewPlayer } from './components/MiniPreviewPlayer';
import { NowPlayingDeck } from './components/NowPlayingDeck';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TopBar } from './components/TopBar';
import { StationProvider } from './context/StationContext';
import { NavTab } from './types';

function StationShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('live');

  return (
    <div className="min-h-screen bg-zinc-900 text-zinc-100 flex flex-col">
      <OfflineIndicator />
      <TopBar activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'live' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">
              <NowPlayingDeck />
              <BroadcastQueuePanel />
            </div>
            <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24">
              <LiveRequestChat />
            </div>
          </div>
        )}

        {activeTab === 'library' && <LibraryView />}
        {activeTab === 'admin' && <AdminDashboard />}
      </main>

      <MiniPreviewPlayer activeTab={activeTab} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StationProvider>
        <StationShell />
      </StationProvider>
    </ErrorBoundary>
  );
}
