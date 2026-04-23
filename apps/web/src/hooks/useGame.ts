'use client';

import { useEffect, useState } from 'react';
import type { RoomState } from '@car-hunt/shared';
import { getSocket } from '@/lib/socket';

export function useGame() {
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onState = (state: RoomState) => setRoomState(state);
    const onError = (payload: { message: string }) => setError(payload.message);

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('room:state', onState);
    s.on('room:error', onError);

    setConnected(s.connected);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('room:state', onState);
      s.off('room:error', onError);
    };
  }, []);

  return { roomState, connected, error, setError };
}

export function getMySocketId(): string | null {
  const s = getSocket();
  return s.id ?? null;
}
