import React, { useState, useCallback, useEffect, useRef } from 'react';
import Map, { Marker, Source, Layer } from 'react-map-gl';
import axios from 'axios';
import { useWebSocket } from './useWebSocket';
import 'mapbox-gl/dist/mapbox-gl.css';

const MAPBOX_TOKEN = process.env.REACT_APP_MAPBOX_TOKEN || 'YOUR_MAPBOX_TOKEN_HERE';
const API = 'http://localhost:8080/api';

function getInitials(name) {
  return name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '??';
}

async function fetchRoute(from, to) {
  if (!from || !to) return null;
  try {
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${from.lng},${from.lat};${to.lng},${to.lat}?geometries=geojson&access_token=${MAPBOX_TOKEN}`;
    const res = await axios.get(url);
    const coords = res.data.routes[0].geometry.coordinates;
    return coords.map(c => ({ lng: c[0], lat: c[1] }));
  } catch (e) {
    console.error("Route fetch failed", e);
    return null;
  }
}

function buildRoute(path) {
  if (!path || path.length < 2) return null;
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: path.map(loc => [loc.lng, loc.lat]),
    },
  };
}

export default function App() {
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState(null);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [currentRide, setCurrentRide] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const driversRef = useRef([]);

  // Ref so WebSocket callbacks always read the latest selectedDriverId (no stale closures)
  const selectedDriverIdRef = useRef(null);
  const setSelectedDriver = (id) => {
    selectedDriverIdRef.current = id;
    setSelectedDriverId(id);
    setPendingRequest(null);
    setCurrentRide(null);
  };

  const selectedDriver = drivers.find(d => d.id === selectedDriverId);

  // When a driver-specific message arrives (RIDE_REQUEST) — fallback channel
  const handleDriverMessage = useCallback((msg) => {
    if (msg.type === 'RIDE_REQUEST') {
      const currentId = selectedDriverIdRef.current;
      if (msg.driverId === currentId) {
        setPendingRequest({ ride: msg.ride, driverId: msg.driverId });
      }
    }
  }, []);

  const handleDrivers = useCallback((data) => {
    const arr = Array.isArray(data) ? data : Object.values(data);
    driversRef.current = arr;
    setDrivers(arr);
    if (!wsConnected) setWsConnected(true);
  }, [wsConnected]);

  const handleRide = useCallback((ride) => {
    const currentId = selectedDriverIdRef.current;

    // ── New ride REQUEST targeting this driver ──
    if (ride.status === 'REQUESTED' && ride.pendingDriverId && ride.pendingDriverId === currentId) {
      setPendingRequest({ ride, driverId: currentId });
      return;
    }

    // ── Ride no longer pending (accepted/rejected/cancelled) ──
    setPendingRequest(prev => {
      if (prev && prev.ride?.id === ride.id && ride.status !== 'REQUESTED') return null;
      return prev;
    });

    // ── Update current ride if it belongs to this driver ──
    if (ride.driverId === currentId) {
      setCurrentRide(ride);
      if (ride.status === 'COMPLETED' || ride.status === 'CANCELLED') {
        setTimeout(() => setCurrentRide(null), 4000);
      }
    }
  }, []);

  useWebSocket({
    onDrivers: handleDrivers,
    onRide: handleRide,
    onDriverMessage: handleDriverMessage,
    driverId: selectedDriverId,
  });

  // Fetch initial drivers
  useEffect(() => {
    axios.get(`${API}/drivers`).then(r => {
      setDrivers(Array.isArray(r.data) ? r.data : Object.values(r.data));
    }).catch(() => {});
  }, []);

  // Fetch active rides to restore state on reload
  useEffect(() => {
    if (!selectedDriverId) return;
    axios.get(`${API}/rides`).then(r => {
      const rides = Array.isArray(r.data) ? r.data : Object.values(r.data);
      const mine = rides.find(ride =>
        ride.driverId === selectedDriverId &&
        ['ACCEPTED', 'STARTED'].includes(ride.status)
      );
      if (mine) setCurrentRide(mine);
    }).catch(() => {});
  }, [selectedDriverId]);

  const acceptRide = async () => {
    if (!pendingRequest) return;
    try {
      const driver = drivers.find(d => d.id === pendingRequest.driverId);
      const ride = pendingRequest.ride;
      
      let routeToPickup = null;
      let routeToDest = null;
      
      if (driver) {
        routeToPickup = await fetchRoute(driver.location, ride.pickup);
        routeToDest = await fetchRoute(ride.pickup, ride.destination);
      }

      const res = await axios.post(`${API}/rides/${ride.id}/accept`, {
        driverId: pendingRequest.driverId,
        routeToPickup,
        routeToDestination: routeToDest,
      });
      setCurrentRide(res.data);
      setPendingRequest(null);
    } catch {
      alert('Could not accept ride (already taken?)');
      setPendingRequest(null);
    }
  };

  const rejectRide = async () => {
    if (!pendingRequest) return;
    try {
      await axios.post(`${API}/rides/${pendingRequest.ride.id}/reject`, {
        driverId: pendingRequest.driverId,
      });
      setPendingRequest(null);
    } catch {
      setPendingRequest(null);
    }
  };

  // Route line for active driver
  let routeGeoJSON = null;
  if (selectedDriver?.currentPath?.length > 1) {
    routeGeoJSON = buildRoute([selectedDriver.location, ...selectedDriver.currentPath]);
  } else if (selectedDriver && currentRide) {
    // Fallback if no path
    const target = currentRide.status === 'ACCEPTED' ? currentRide.pickup : currentRide.destination;
    routeGeoJSON = buildRoute([selectedDriver.location, target]);
  }

  const rideStatusLabel = {
    ACCEPTED: '🚦 Go to Pickup',
    STARTED: '🏎️ Drive to Destination',
    COMPLETED: '✅ Ride Completed',
    CANCELLED: '❌ Ride Cancelled',
  };

  return (
    <div className="app">
      {/* ──── MAP ──── */}
      <div className="map-container">
        <Map
          initialViewState={{ longitude: 78.0322, latitude: 30.3165, zoom: 13 }}
          mapboxAccessToken={MAPBOX_TOKEN}
          mapStyle="mapbox://styles/mapbox/dark-v11"
          style={{ width: '100%', height: '100%' }}
          transformRequest={(url, resourceType) => {
            if (url.includes('events.mapbox.com')) return { url: 'about:blank' };
            return { url };
          }}
        >
          {/* All drivers */}
          {drivers.map(d => (
            <Marker key={d.id} longitude={d.location.lng} latitude={d.location.lat} anchor="center">
              <div
                onClick={() => setSelectedDriver(d.id)}
                title={`${d.name} — ${d.status}`}
                style={{
                  width: d.id === selectedDriverId ? 40 : 32,
                  height: d.id === selectedDriverId ? 40 : 32,
                  borderRadius: '50%',
                  background: d.avatarColor || '#FF6B35',
                  border: d.id === selectedDriverId
                    ? '3px solid #FF6B35'
                    : d.status === 'IDLE' ? '2px solid #00D4AA'
                    : d.status === 'ON_RIDE' ? '2px solid #6C63FF'
                    : '2px solid #FFD166',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: d.id === selectedDriverId ? 13 : 11,
                  fontWeight: 700, color: '#fff',
                  cursor: 'pointer',
                  boxShadow: d.id === selectedDriverId
                    ? '0 0 16px rgba(255,107,53,0.8)'
                    : d.status === 'IDLE' ? '0 0 8px rgba(0,212,170,0.4)' : '0 0 8px rgba(108,99,255,0.3)',
                  transition: 'all 0.3s',
                  zIndex: d.id === selectedDriverId ? 10 : 1,
                }}
              >
                {getInitials(d.name)}
              </div>
            </Marker>
          ))}

          {/* Pickup marker */}
          {currentRide?.pickup && (
            <Marker longitude={currentRide.pickup.lng} latitude={currentRide.pickup.lat} anchor="bottom">
              <div style={{ fontSize: 28, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }}>📍</div>
            </Marker>
          )}

          {/* Destination marker */}
          {currentRide?.destination && (
            <Marker longitude={currentRide.destination.lng} latitude={currentRide.destination.lat} anchor="bottom">
              <div style={{ fontSize: 28, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }}>🏁</div>
            </Marker>
          )}

          {/* Route line */}
          {routeGeoJSON && (
            <Source id="route" type="geojson" data={routeGeoJSON}>
              <Layer id="route-line" type="line" paint={{
                'line-color': '#FF6B35', 'line-width': 3, 'line-opacity': 0.85,
                'line-dasharray': [2, 1],
              }} />
            </Source>
          )}
        </Map>
      </div>

      {/* ──── SIDEBAR ──── */}
      <div className="sidebar">
        <div className="header">
          <div className="header-logo">
            🚘 RideShare
            <span>Driver App — Port 3001</span>
          </div>
          <div style={{ position: 'absolute', top: 20, right: 20, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span className={`ws-dot ${wsConnected ? 'connected' : ''}`}></span>
            <span style={{ opacity: 0.8 }}>{wsConnected ? 'Live' : 'Connecting...'}</span>
          </div>
        </div>

        {/* ── Select Driver ── */}
        <div className="section">
          <div className="section-title">Selected Driver</div>
          {!selectedDriver ? (
            <div className="select-hint">
              Click a driver on the map to manage them
              <strong>👆 Select a Driver</strong>
            </div>
          ) : (
            <div className="active-driver-card">
              <div className="adc-header">
                <div className="adc-avatar" style={{ background: selectedDriver.avatarColor }}>
                  {getInitials(selectedDriver.name)}
                </div>
                <div>
                  <div className="adc-name">{selectedDriver.name}</div>
                  <div className="adc-id">{selectedDriver.id} · {selectedDriver.phone}</div>
                  <span className={`status-badge ${selectedDriver.status}`}>
                    {selectedDriver.status === 'IDLE' ? '● Available'
                      : selectedDriver.status === 'ON_RIDE' ? '● On Ride'
                      : '● Going to Pickup'}
                  </span>
                </div>
              </div>
              <div className="stat-grid">
                <div className="stat-box">
                  <div className="stat-val">{selectedDriver.ridesCompleted}</div>
                  <div className="stat-key">Rides Done</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">{Math.floor(selectedDriver.idleTimeSeconds / 60)}m</div>
                  <div className="stat-key">Idle Time</div>
                </div>
                <div className="stat-box">
                  <div className="stat-val">{selectedDriver.location.lat.toFixed(3)}</div>
                  <div className="stat-key">Latitude</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Incoming Ride Request ── */}
        {pendingRequest && (
          <div className="section">
            <div className="section-title" style={{ color: 'var(--accent)' }}>⚡ Incoming Ride Request</div>
            <div className="ride-request-panel">
              <h3>🛎️ New Ride Request!</h3>
              <div className="ride-info-row">
                <span className="k">Rider</span>
                <span className="v">{pendingRequest.ride.riderName}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Pickup</span>
                <span className="v">{pendingRequest.ride.pickup?.name}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Destination</span>
                <span className="v">{pendingRequest.ride.destination?.name}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Fare</span>
                <span className="v" style={{ color: 'var(--accent)', fontWeight: 700 }}>₹{pendingRequest.ride.fare}</span>
              </div>
              <div className="action-btns">
                <button className="accept-btn" onClick={acceptRide}>✅ Accept</button>
                <button className="reject-btn" onClick={rejectRide}>❌ Reject</button>
              </div>
            </div>
          </div>
        )}

        {/* ── Current Ride ── */}
        {currentRide && !pendingRequest && (
          <div className="section">
            <div className="section-title">Current Ride</div>
            <div className="current-ride-panel">
              <h3>Active Ride</h3>
              <span className={`ride-status-badge ${currentRide.status}`}>
                {rideStatusLabel[currentRide.status] || currentRide.status}
              </span>
              <div className="ride-info-row">
                <span className="k">Rider</span>
                <span className="v">{currentRide.riderName}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Pickup</span>
                <span className="v">{currentRide.pickup?.name}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Destination</span>
                <span className="v">{currentRide.destination?.name}</span>
              </div>
              <div className="fare-display">
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Fare</div>
                  <div className="fare-amount">₹{currentRide.fare}</div>
                </div>
                <div style={{ fontSize: 28 }}>💰</div>
              </div>
              {currentRide.status === 'ACCEPTED' && (
                <div style={{ marginTop: 12, padding: '10px 12px', background: 'rgba(0,212,170,0.08)', borderRadius: 10, fontSize: 13, color: 'var(--green)', border: '1px solid rgba(0,212,170,0.2)' }}>
                  🚦 Navigate to pickup. Ride starts automatically when you arrive.
                </div>
              )}
              {currentRide.status === 'STARTED' && (
                <div style={{ marginTop: 12, padding: '10px 12px', background: 'rgba(108,99,255,0.08)', borderRadius: 10, fontSize: 13, color: 'var(--purple)', border: '1px solid rgba(108,99,255,0.2)' }}>
                  🏎️ Rider is in the car. Drive to destination!
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── All Drivers List ── */}
        <div className="section" style={{ flex: 1 }}>
          <div className="section-title">All Drivers ({drivers.length})</div>
          <div className="drivers-list">
            {drivers.map(d => (
              <div
                key={d.id}
                className={`driver-item ${d.id === selectedDriverId ? 'selected' : ''}`}
                onClick={() => setSelectedDriver(d.id)}
              >
                <div className="av" style={{ background: d.avatarColor }}>{getInitials(d.name)}</div>
                <div className="dn">{d.name}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>{d.ridesCompleted}✓</div>
                <span className={`ds ${d.status}`}>
                  {d.status === 'IDLE' ? '● Free' : d.status === 'ON_RIDE' ? '● On ride' : '● En route'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Stats ── */}
        <div className="section">
          <div className="section-title">Fleet Stats</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {[
              { label: 'Total', val: drivers.length },
              { label: 'Free', val: drivers.filter(d => d.status === 'IDLE').length },
              { label: 'On Ride', val: drivers.filter(d => d.status === 'ON_RIDE').length },
              { label: 'Pickup', val: drivers.filter(d => d.status === 'GOING_TO_PICKUP').length },
            ].map(s => (
              <div key={s.label} style={{
                background: 'var(--surface2)', borderRadius: 8, padding: '8px 6px',
                border: '1px solid var(--border)', textAlign: 'center',
              }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{s.val}</div>
                <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
