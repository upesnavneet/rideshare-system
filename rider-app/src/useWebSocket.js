import { useEffect, useRef, useCallback } from 'react';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';

const BACKEND = 'http://localhost:8080';

export function useWebSocket({ onDrivers, onRide, onDriverMessage, driverId }) {
  const clientRef = useRef(null);

  // Store latest callbacks in refs
  const cbs = useRef({ onDrivers, onRide, onDriverMessage });
  useEffect(() => {
    cbs.current = { onDrivers, onRide, onDriverMessage };
  }, [onDrivers, onRide, onDriverMessage]);

  const connect = useCallback(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS(`${BACKEND}/ws`),
      reconnectDelay: 3000,
      onConnect: () => {
        // Subscribe to driver positions
        client.subscribe('/topic/drivers', (msg) => {
          try { cbs.current.onDrivers?.(JSON.parse(msg.body)); } catch {}
        });
        // Subscribe to ride updates
        client.subscribe('/topic/rides', (msg) => {
          try { cbs.current.onRide?.(JSON.parse(msg.body)); } catch {}
        });
        // Subscribe to per-driver messages (for driver app)
        if (driverId) {
          client.subscribe(`/topic/driver/${driverId}`, (msg) => {
            try { cbs.current.onDriverMessage?.(JSON.parse(msg.body)); } catch {}
          });
        }
      },
    });
    client.activate();
    clientRef.current = client;
  }, [driverId]);

  useEffect(() => {
    connect();
    return () => { clientRef.current?.deactivate(); };
  }, [connect]);

  return clientRef;
}
