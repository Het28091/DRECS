'use client';
import { createContext, useEffect, useState, ReactNode } from 'react';
import { Socket } from 'socket.io-client';
import { useAuth } from '@/hooks/useAuth';
import { getSocket } from '@/lib/socket';
export const SocketContext = createContext<{ socket: Socket | null; isConnected: boolean }>({ socket: null, isConnected: false });
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  useEffect(() => {
    if (!user) return;
    const instance = getSocket();
    instance.auth = { account: user.id };
    const connected = () => setIsConnected(true);
    const disconnected = (reason: string) => {
      setIsConnected(false);
      if (reason === 'io server disconnect') window.dispatchEvent(new Event('drecs:expired'));
    };
    instance.on('connect', connected);
    instance.on('disconnect', disconnected);
    setSocket(instance);
    instance.connect();
    return () => {
      instance.off('connect', connected);
      instance.off('disconnect', disconnected);
      instance.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [user?.id]);
  return <SocketContext.Provider value={{ socket, isConnected }}>{children}</SocketContext.Provider>;
}
