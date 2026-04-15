/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import GameCanvas from './components/GameCanvas';

export default function App() {
  const [joined, setJoined] = useState(false);
  const [username, setUsername] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);

  const publicHost = import.meta.env.VITE_PUBLIC_HOST || '192.168.20.40';
  const inviteLink = `${window.location.protocol}//${publicHost}:3000${window.location.pathname}`;

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      window.prompt('Copy this invite link', inviteLink);
    }
  };

  if (!joined) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-white font-sans">
        <div className="bg-zinc-900 p-8 rounded-xl border border-zinc-800 shadow-2xl max-w-md w-full">
          <h1 className="text-3xl font-bold mb-2 text-center bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">MMO Lite</h1>
          <p className="text-zinc-400 text-center mb-8">Enter the real-time arena</p>
          
          <form onSubmit={(e) => { e.preventDefault(); setJoined(true); }} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Username</label>
              <input 
                type="text" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                placeholder="Player123"
                required
                maxLength={16}
              />
            </div>
            <button 
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            >
              Join World
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      <header className="bg-zinc-900 border-b border-zinc-800 px-6 py-4 flex flex-col gap-3 md:flex-row md:justify-between md:items-center">
        <h1 className="text-xl font-bold text-white">MMO Lite</h1>
        <div className="flex flex-col gap-2 md:items-end">
          <div className="text-zinc-400 text-sm">
            Playing as <span className="text-white font-medium">{username}</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={inviteLink}
              className="w-full md:w-[360px] rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 outline-none"
            />
            <button
              type="button"
              onClick={copyInviteLink}
              className="shrink-0 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-700"
            >
              {inviteCopied ? 'Copied' : 'Copy invite'}
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 relative overflow-hidden">
        <GameCanvas username={username} />
      </main>
    </div>
  );
}
