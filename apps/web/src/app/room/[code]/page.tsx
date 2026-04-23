'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useGame } from '@/hooks/useGame';
import { getSocket } from '@/lib/socket';
import { Lobby } from '@/components/Lobby';
import { RoundView } from '@/components/RoundView';
import { Scoreboard } from '@/components/Scoreboard';
import { Podium } from '@/components/Podium';

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const { roomState, connected } = useGame();
  const [mySocketId, setMySocketId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  // On mount: if we're not yet in a room state and we have a name in sessionStorage,
  // try auto-join (covers page refresh).
  useEffect(() => {
    const s = getSocket();
    const setId = () => setMySocketId(s.id ?? null);
    s.on('connect', setId);
    setId();
    return () => { s.off('connect', setId); };
  }, []);

  useEffect(() => {
    const s = getSocket();
    if (!params?.code) return;

    // If server already sent us a state for this room, nothing to do.
    if (roomState && roomState.code === params.code.toUpperCase()) return;

    // Attempt (re)join using the stored name.
    const name = typeof window !== 'undefined' ? sessionStorage.getItem('car-hunt-name') : null;
    if (!name) {
      router.replace('/');
      return;
    }

    // Safety timeout: if we can't connect/join within 8s, fail gracefully.
    const bailout = setTimeout(() => {
      setJoinError('Impossible de rejoindre la partie. Le serveur ne répond pas ou la partie n\'existe plus.');
    }, 8000);

    const doJoin = () => {
      s.emit('room:join', { code: params.code.toUpperCase(), name }, res => {
        clearTimeout(bailout);
        if (!res.ok) {
          setJoinError(res.error);
        }
      });
    };

    if (s.connected) doJoin();
    else s.once('connect', doJoin);

    return () => clearTimeout(bailout);
  }, [params?.code, roomState, router]);

  function leave() {
    getSocket().emit('room:leave');
    sessionStorage.removeItem('car-hunt-name');
    router.push('/');
  }

  function backHome() {
    sessionStorage.removeItem('car-hunt-name');
    router.replace('/');
  }

  if (joinError) {
    return (
      <div className="panel p-8 text-center space-y-4">
        <div className="text-4xl">😕</div>
        <div className="text-accent font-semibold">{joinError}</div>
        <button className="btn btn-primary" onClick={backHome}>Retour à l&apos;accueil</button>
      </div>
    );
  }
  if (!connected || !roomState) {
    return (
      <div className="panel p-6 text-center space-y-4">
        <div className="text-muted">Connexion à la partie…</div>
        <button className="btn btn-ghost text-xs" onClick={backHome}>Annuler et retour à l&apos;accueil</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center">
        <div>
          <div className="text-xs text-muted uppercase tracking-widest">Partie</div>
          <div className="font-mono font-bold text-lg">{roomState.code}</div>
        </div>
        <button className="btn btn-ghost text-sm" onClick={leave}>
          Quitter
        </button>
      </header>

      {roomState.phase === 'LOBBY' && <Lobby state={roomState} mySocketId={mySocketId} />}
      {roomState.phase === 'ROUND' && <RoundView state={roomState} mySocketId={mySocketId} />}
      {roomState.phase === 'RECAP' && <Scoreboard state={roomState} mySocketId={mySocketId} />}
      {roomState.phase === 'PODIUM' && <Podium state={roomState} mySocketId={mySocketId} />}
    </div>
  );
}
