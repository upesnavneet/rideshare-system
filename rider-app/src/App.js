import React, { useState, useCallback, useRef, useEffect } from 'react';
import Map, { Marker, Source, Layer } from 'react-map-gl';
import axios from 'axios';
import { useWebSocket } from './useWebSocket';
import 'mapbox-gl/dist/mapbox-gl.css';

const MAPBOX_TOKEN = process.env.REACT_APP_MAPBOX_TOKEN || 'YOUR_MAPBOX_TOKEN_HERE';
const API = 'http://localhost:8080/api';

const DEHRADUN_LOCATIONS = [
  { name: 'ISBT Dehradun', lat: 30.3255, lng: 78.0412 },
  { name: 'Clock Tower (Ghanta Ghar)', lat: 30.3165, lng: 78.0322 },
  { name: 'Rajpur Road', lat: 30.3433, lng: 78.0451 },
  { name: 'UPES Bidholi', lat: 30.3974, lng: 77.9682 },
  { name: 'Pacific Mall', lat: 30.3271, lng: 78.0201 },
  { name: 'Mussoorie Diversion', lat: 30.3673, lng: 78.0731 },
];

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

function getETA(driver, pickup) {
  if (!driver || !pickup) return null;
  const dLat = driver.location.lat - pickup.lat;
  const dLng = driver.location.lng - pickup.lng;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng) * 111; // rough km
  const minutes = Math.max(1, Math.round(dist / 0.4 * 2)); // simulated
  return minutes;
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
  const [activeRide, setActiveRide] = useState(null);
  const [pickup, setPickup] = useState(null);
  const [destination, setDestination] = useState(null);
  const [selectMode, setSelectMode] = useState(null); // 'pickup' | 'destination'
  const [wsConnected, setWsConnected] = useState(false);
  const riderId = useRef('rider-' + Math.random().toString(36).slice(2, 8));

  const handleDrivers = useCallback((data) => {
    setDrivers(Array.isArray(data) ? data : Object.values(data));
    if (!wsConnected) setWsConnected(true);
  }, [wsConnected]);

  const handleRide = useCallback((ride) => {
    if (ride.riderId === riderId.current) {
      setActiveRide(ride);
    }
  }, []);

  useWebSocket({ onDrivers: handleDrivers, onRide: handleRide });

  // Fetch initial state
  useEffect(() => {
    axios.get(`${API}/drivers`).then(r => {
      setDrivers(Array.isArray(r.data) ? r.data : Object.values(r.data));
    }).catch(() => {});
  }, []);

  const handleMapClick = useCallback((e) => {
    if (!selectMode) return;
    const { lat, lng } = e.lngLat;
    const loc = { lat, lng, name: selectMode === 'pickup' ? 'Custom Pickup' : 'Custom Destination' };
    if (selectMode === 'pickup') setPickup(loc);
    else setDestination(loc);
    setSelectMode(null);
  }, [selectMode]);

  const requestRide = async () => {
    if (!pickup || !destination) return;
    try {
      const res = await axios.post(`${API}/rides/request`, {
        riderId: riderId.current,
        riderName: 'Rider User',
        pickup,
        destination,
      });
      const ride = res.data;
      setActiveRide(ride);

      // Auto-assign: accept the ride on behalf of the matched driver
      if (ride.pendingDriverId) {
        try {
          // Try to get driver location from local state first, then fallback to API
          let driverLoc = null;
          const localDriver = drivers.find(x => x.id === ride.pendingDriverId);
          if (localDriver) {
            driverLoc = localDriver.location;
          } else {
            // Fetch from backend directly
            const dRes = await axios.get(`${API}/drivers`);
            const allDrivers = Array.isArray(dRes.data) ? dRes.data : Object.values(dRes.data);
            const found = allDrivers.find(x => x.id === ride.pendingDriverId);
            if (found) driverLoc = found.location;
          }

          // Try Mapbox routes, but accept even without them
          let routeToPickup = null;
          let routeToDest = null;
          if (driverLoc) {
            routeToPickup = await fetchRoute(driverLoc, ride.pickup);
            routeToDest = await fetchRoute(ride.pickup, ride.destination);
          }

          await axios.post(`${API}/rides/${ride.id}/accept`, {
            driverId: ride.pendingDriverId,
            routeToPickup,
            routeToDestination: routeToDest,
          });
          console.log('✅ Auto-accepted ride for driver', ride.pendingDriverId);
        } catch (autoErr) {
          console.warn('Auto-accept failed (may already be accepted):', autoErr);
        }
      }

    } catch (e) {
      console.error('Ride request failed:', e);
      alert('Failed to request ride. Is the backend running?');
    }
  };

  const cancelRide = () => setActiveRide(null);

  const assignedDriver = activeRide?.driverId
    ? drivers.find(d => d.id === activeRide.driverId)
    : null;

  const eta = getETA(assignedDriver, pickup);
  let routeGeoJSON = null;
  if (assignedDriver?.currentPath?.length > 1) {
    routeGeoJSON = buildRoute([assignedDriver.location, ...assignedDriver.currentPath]);
  } else if (assignedDriver && activeRide) {
    const target = activeRide.status === 'ACCEPTED' ? activeRide.pickup : activeRide.destination;
    routeGeoJSON = buildRoute([assignedDriver.location, target]);
  } else if (pickup && destination && !activeRide) {
    routeGeoJSON = buildRoute([pickup, destination]);
  }

  const statusLabels = {
    REQUESTED: '🔍 Finding Driver...',
    ACCEPTED: '🚗 Driver On the Way',
    STARTED: '🏎️ Ride in Progress',
    COMPLETED: '✅ Ride Completed',
    CANCELLED: '❌ Cancelled',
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
          onClick={handleMapClick}
          cursor={selectMode ? 'crosshair' : 'grab'}
          transformRequest={(url, resourceType) => {
            if (url.includes('events.mapbox.com')) return { url: 'about:blank' };
            return { url };
          }}
        >
          {/* Driver markers */}
          {drivers.map(d => (
            <Marker key={d.id} longitude={d.location.lng} latitude={d.location.lat} anchor="center">
              <div title={`${d.name} — ${d.status}`} style={{
                width: 32, height: 32, borderRadius: '50%',
                background: d.avatarColor || '#6C63FF',
                border: d.status === 'IDLE' ? '2px solid #00D4AA'
                  : d.status === 'ON_RIDE' ? '2px solid #6C63FF'
                  : '2px solid #FFD166',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700, color: '#fff',
                cursor: 'default',
                boxShadow: d.status === 'IDLE' ? '0 0 8px rgba(0,212,170,0.5)' : '0 0 8px rgba(108,99,255,0.4)',
                transform: d.status !== 'IDLE' ? 'scale(1.15)' : 'scale(1)',
                transition: 'all 0.3s',
              }}>
                {getInitials(d.name)}
              </div>
            </Marker>
          ))}

          {/* Pickup marker */}
          {pickup && (
            <Marker longitude={pickup.lng} latitude={pickup.lat} anchor="bottom">
              <div style={{ fontSize: 28, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}>📍</div>
            </Marker>
          )}

          {/* Destination marker */}
          {destination && (
            <Marker longitude={destination.lng} latitude={destination.lat} anchor="bottom">
              <div style={{ fontSize: 28, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}>🏁</div>
            </Marker>
          )}

          {/* Route line */}
          {routeGeoJSON && (
            <Source id="route" type="geojson" data={routeGeoJSON}>
              <Layer id="route-line" type="line" paint={{
                'line-color': '#6C63FF', 'line-width': 3, 'line-opacity': 0.8,
                'line-dasharray': [2, 1],
              }} />
            </Source>
          )}
        </Map>

        {selectMode && (
          <div className="map-hint">
            Click on the map to set your <strong>{selectMode}</strong> location
          </div>
        )}
      </div>

      {/* ──── SIDEBAR ──── */}
      <div className="sidebar">
        <div className="header">
          <div className="header-logo">
            🚗 RideShare
            <span>Rider App — Port 3000</span>
          </div>
          <div style={{ position: 'absolute', top: 20, right: 20, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span className={`ws-dot ${wsConnected ? 'connected' : ''}`}></span>
            <span style={{ opacity: 0.8 }}>{wsConnected ? 'Live' : 'Connecting...'}</span>
          </div>
        </div>

        {/* ── Location Selection ── */}
        {!activeRide || ['COMPLETED', 'CANCELLED'].includes(activeRide.status) ? (
          <div className="section">
            <div className="section-title">Select Locations</div>

            <button className={`loc-btn ${selectMode === 'pickup' ? 'active' : ''}`}
              onClick={() => setSelectMode(selectMode === 'pickup' ? null : 'pickup')}>
              <span className="dot pickup"></span>
              <div className="label">
                <div className="name">{pickup?.name || 'Set Pickup'}</div>
                <div className="hint">{pickup ? `${pickup.lat.toFixed(4)}, ${pickup.lng.toFixed(4)}` : 'Click map or choose below'}</div>
              </div>
            </button>

            <button className={`loc-btn ${selectMode === 'destination' ? 'active' : ''}`}
              onClick={() => setSelectMode(selectMode === 'destination' ? null : 'destination')}>
              <span className="dot dest"></span>
              <div className="label">
                <div className="name">{destination?.name || 'Set Destination'}</div>
                <div className="hint">{destination ? `${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}` : 'Click map or choose below'}</div>
              </div>
            </button>

            <div className="section-title" style={{ marginTop: 12 }}>Quick Locations</div>
            <div className="loc-grid">
              {DEHRADUN_LOCATIONS.map(loc => (
                <button key={loc.name} className="preset-btn" onClick={() => {
                  if (selectMode === 'pickup' || !pickup) {
                    setPickup(loc);
                    setSelectMode(!destination ? 'destination' : null);
                  } else {
                    setDestination(loc);
                    setSelectMode(null);
                  }
                }}>
                  {loc.name.split(' ')[0]}
                </button>
              ))}
            </div>

            {pickup && destination && (
              <div style={{ marginTop: 12 }}>
                <div className="fare-display">
                  <div>
                    <div className="fare-label">Estimated Fare</div>
                    <div className="fare-amount">₹{Math.round(pickup && destination
                      ? (Math.sqrt(Math.pow(pickup.lat - destination.lat, 2) + Math.pow(pickup.lng - destination.lng, 2)) * 111 * 15 + 30)
                      : 0)}</div>
                  </div>
                  <div style={{ fontSize: 28 }}>💳</div>
                </div>
                <button className="request-btn" style={{ marginTop: 10 }} onClick={requestRide}>
                  🚗 Request Ride
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ── Active Ride Panel ── */
          <div className="section">
            <div className="section-title">Active Ride</div>
            <div className="status-panel">
              <span className={`status-badge ${activeRide.status}`}>
                {statusLabels[activeRide.status] || activeRide.status}
              </span>

              <div className="ride-info-row">
                <span className="k">Pickup</span>
                <span className="v">{activeRide.pickup?.name}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Destination</span>
                <span className="v">{activeRide.destination?.name}</span>
              </div>
              <div className="ride-info-row">
                <span className="k">Ride ID</span>
                <span className="v" style={{ fontSize: 11, color: 'var(--muted)' }}>{activeRide.id}</span>
              </div>

              <div className="fare-display" style={{ marginTop: 10 }}>
                <div>
                  <div className="fare-label">Fare</div>
                  <div className="fare-amount">₹{activeRide.fare}</div>
                </div>
                <div style={{ fontSize: 24 }}>💳</div>
              </div>

              {/* Driver card */}
              {assignedDriver && (
                <div className="driver-card">
                  <div className="driver-avatar" style={{ background: assignedDriver.avatarColor }}>
                    {getInitials(assignedDriver.name)}
                  </div>
                  <div>
                    <div className="driver-name">{assignedDriver.name}</div>
                    <div className="driver-eta">
                      {activeRide.status === 'ACCEPTED' && eta ? `ETA: ~${eta} min` : ''}
                      {activeRide.status === 'STARTED' ? '🏎️ On the way to destination' : ''}
                    </div>
                  </div>
                </div>
              )}

              {/* Progress */}
              {['ACCEPTED', 'STARTED'].includes(activeRide.status) && (
                <div className="progress-wrap">
                  <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{activeRide.status === 'ACCEPTED' ? 'Driver Arriving' : 'Trip in Progress'}</span>
                    <span>{activeRide.status === 'STARTED' ? '~50%' : '~25%'}</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: activeRide.status === 'STARTED' ? '60%' : '30%' }}></div>
                  </div>
                </div>
              )}

              {activeRide.status === 'REQUESTED' && (
                <button onClick={cancelRide} style={{
                  width: '100%', marginTop: 12, padding: '10px',
                  background: 'rgba(255,107,107,0.1)', border: '1px solid rgba(255,107,107,0.3)',
                  borderRadius: 10, color: 'var(--accent2)', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 14, fontWeight: 600,
                }}>
                  Cancel Request
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Driver List ── */}
        <div className="section">
          <div className="section-title">Nearby Drivers ({drivers.filter(d => d.status === 'IDLE').length} available)</div>
          <div className="drivers-list">
            {drivers.slice(0, 8).map(d => (
              <div key={d.id} className="driver-item">
                <div className="av" style={{ background: d.avatarColor }}>{getInitials(d.name)}</div>
                <div className="dn">{d.name}</div>
                <span className={`ds ${d.status}`}>
                  {d.status === 'IDLE' ? '● Free' : d.status === 'ON_RIDE' ? '● On ride' : '● En route'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Stats ── */}
        <div className="section">
          <div className="section-title">Live Stats</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { label: 'Total Drivers', val: drivers.length },
              { label: 'Available', val: drivers.filter(d => d.status === 'IDLE').length },
              { label: 'On Rides', val: drivers.filter(d => d.status === 'ON_RIDE').length },
              { label: 'En Route', val: drivers.filter(d => d.status === 'GOING_TO_PICKUP').length },
            ].map(s => (
              <div key={s.label} style={{
                background: 'var(--surface2)', borderRadius: 10, padding: '10px 12px',
                border: '1px solid var(--border)',
              }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent)' }}>{s.val}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
