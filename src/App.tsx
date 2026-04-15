import React, { useState } from 'react';
import GameCanvas from './components/GameCanvas';
import PlatformerCanvas from './components/PlatformerCanvas';
import { Gamepad2, Activity } from 'lucide-react';

export default function App() {
  const [joined, setJoined] = useState(false);
  const [username, setUsername] = useState('');
  const [gameType, setGameType] = useState<'slither' | 'race' | null>(null);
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

  if (!joined || !gameType) {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center text-white font-sans px-4">
        <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-2xl shadow-2xl max-w-md w-full">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-extrabold mb-2 tracking-tight text-white">MMO Lite</h1>
            <p className="text-zinc-400 text-sm">Select your game protocol</p>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (gameType) setJoined(true); }} className="space-y-6">
            
            {/* Game Selection */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                type="button"
                onClick={() => setGameType('slither')}
                className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all ${
                  gameType === 'slither' 
                  ? 'border-blue-500 bg-blue-500/10 text-blue-400 shadow-sm' 
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-300'
                }`}
              >
                <Gamepad2 size={24} className="mb-2" />
                <span className="font-semibold text-sm">Slither Arena</span>
              </button>

              <button
                type="button"
                onClick={() => setGameType('race')}
                className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all ${
                  gameType === 'race' 
                  ? 'border-rose-500 bg-rose-500/10 text-rose-400 shadow-sm' 
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-300'
                }`}
              >
                <Activity size={24} className="mb-2" />
                <span className="font-semibold text-sm">Platform Race</span>
              </button>
            </div>

            {/* Username Input */}
            <div className={`transition-opacity duration-300 ${gameType ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Username</label>
              <input 
                type="text" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 transition-colors placeholder:text-zinc-700"
                placeholder="Enter player name..."
                required
                maxLength={16}
                disabled={!gameType}
              />
            </div>

            <button 
              type="submit"
              disabled={!gameType || !username.trim()}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:bg-zinc-800 text-white font-semibold py-3 px-4 rounded-xl transition-colors"
            >
              Join Server
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Active Game Header
  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col font-sans">
      <header className="bg-zinc-900 border-b border-zinc-800 px-6 py-4 flex flex-col gap-3 md:flex-row md:justify-between md:items-center relative z-20">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => { setJoined(false); setGameType(null); }}
            className="text-zinc-400 hover:text-white transition-colors text-sm font-medium bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg"
          >
            ← Leave
          </button>
          <h1 className="text-xl font-bold text-white tracking-tight">
            MMO Lite <span className="text-zinc-500 font-normal">/</span> <span className={gameType === 'slither' ? 'text-blue-400' : 'text-rose-400'}>{gameType === 'slither' ? 'Slither' : 'Platformer'}</span>
          </h1>
        </div>
        
        <div className="flex flex-col gap-2 md:items-end">
          <div className="flex items-center gap-3">
            <div className="text-zinc-400 text-sm">
              Playing as <span className="text-white font-medium">{username}</span>
            </div>
            <div className="flex items-center gap-2 ml-2">
              <input
                readOnly
                value={inviteLink}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="w-[180px] md:w-[240px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 outline-none"
              />
              <button
                type="button"
                onClick={copyInviteLink}
                className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700"
              >
                {inviteCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </header>
      
      <main className="flex-1 relative overflow-hidden bg-black">
        {gameType === 'slither' ? <GameCanvas username={username} /> : <PlatformerCanvas username={username} />}
      </main>
    </div>
  );
}
