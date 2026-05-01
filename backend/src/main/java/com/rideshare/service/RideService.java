package com.rideshare.service;

import com.rideshare.model.Driver;
import com.rideshare.model.Location;
import com.rideshare.model.Ride;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RideService {

    private final Map<String, Ride> rides = new ConcurrentHashMap<>();
    // rideId -> ranked driver list for reassignment
    private final Map<String, List<Driver>> rideMatchQueue = new ConcurrentHashMap<>();

    @Autowired
    private DriverService driverService;

    @Autowired
    private MatchingService matchingService;

    @Autowired
    private SimpMessagingTemplate messaging;

    public Ride createRide(String riderId, String riderName,
                            com.rideshare.model.Location pickup,
                            com.rideshare.model.Location destination) {
        String id = "ride-" + UUID.randomUUID().toString().substring(0, 8);
        Ride ride = new Ride(id, riderId, riderName, pickup, destination);
        rides.put(id, ride);

        // Rank available drivers
        List<Driver> available = driverService.getAvailableDrivers();
        List<Driver> ranked = matchingService.rankDrivers(available, ride, "fairness");
        rideMatchQueue.put(id, ranked);

        if (ranked.isEmpty()) {
            ride.setStatus(Ride.Status.CANCELLED);
            broadcastRide(ride);
            return ride;
        }

        // Send request to best driver
        sendToNextDriver(ride);
        return ride;
    }

    public synchronized Ride acceptRide(String rideId, String driverId, List<Location> routeToPickup, List<Location> routeToDestination) {
        Ride ride = rides.get(rideId);
        if (ride == null || ride.getStatus() != Ride.Status.REQUESTED) return null;

        Driver driver = driverService.getDriver(driverId);
        if (driver == null) return null;

        // Thread-safe lock
        if (!driver.tryLock()) return null;

        ride.setStatus(Ride.Status.ACCEPTED);
        ride.setDriverId(driverId);
        ride.setAcceptedAt(Instant.now().toEpochMilli());
        ride.setRouteToPickup(routeToPickup);
        ride.setRouteToDestination(routeToDestination);

        driver.setStatus(Driver.Status.GOING_TO_PICKUP);
        driver.setCurrentRideId(rideId);
        
        // Start driver along the pickup path
        if (routeToPickup != null && !routeToPickup.isEmpty()) {
            driver.setCurrentPath(new ArrayList<>(routeToPickup));
        } else {
            driver.setCurrentPath(null);
        }

        broadcastRide(ride);
        broadcastDrivers();
        return ride;
    }

    public synchronized Ride rejectRide(String rideId, String driverId) {
        Ride ride = rides.get(rideId);
        if (ride == null || ride.getStatus() != Ride.Status.REQUESTED) return null;

        ride.addRejectedDriver(driverId);
        ride.incrementMatchIndex();

        List<Driver> queue = rideMatchQueue.get(rideId);
        if (queue == null) return null;

        // Try next available driver in queue
        boolean found = false;
        while (ride.getCurrentMatchIndex() < queue.size()) {
            Driver next = queue.get(ride.getCurrentMatchIndex());
            if (!ride.getRejectedDriverIds().contains(next.getId())
                    && next.getStatus() == Driver.Status.IDLE) {
                sendToNextDriver(ride);
                found = true;
                break;
            }
            ride.incrementMatchIndex();
        }

        if (!found) {
            ride.setStatus(Ride.Status.CANCELLED);
            broadcastRide(ride);
        }

        return ride;
    }

    public Ride startRide(String rideId) {
        Ride ride = rides.get(rideId);
        if (ride == null || ride.getStatus() != Ride.Status.ACCEPTED) return null;
        ride.setStatus(Ride.Status.STARTED);
        ride.setStartedAt(Instant.now().toEpochMilli());

        Driver driver = driverService.getDriver(ride.getDriverId());
        if (driver != null) {
            driver.setStatus(Driver.Status.ON_RIDE);
            List<Location> destPath = ride.getRouteToDestination();
            if (destPath != null && !destPath.isEmpty()) {
                driver.setCurrentPath(new ArrayList<>(destPath));
            } else {
                driver.setCurrentPath(null);
            }
        }

        broadcastRide(ride);
        broadcastDrivers();
        return ride;
    }

    public Ride completeRide(String rideId) {
        Ride ride = rides.get(rideId);
        if (ride == null) return null;
        ride.setStatus(Ride.Status.COMPLETED);
        ride.setCompletedAt(Instant.now().toEpochMilli());

        Driver driver = driverService.getDriver(ride.getDriverId());
        if (driver != null) {
            driver.setStatus(Driver.Status.IDLE);
            driver.setCurrentRideId(null);
            driver.incrementRidesCompleted();
            driver.setIdleSinceMs(Instant.now().toEpochMilli());
            driver.unlock();
        }

        broadcastRide(ride);
        broadcastDrivers();
        return ride;
    }

    public Collection<Ride> getAllRides() { return rides.values(); }

    public Ride getRide(String id) { return rides.get(id); }

    private void sendToNextDriver(Ride ride) {
        List<Driver> queue = rideMatchQueue.get(ride.getId());
        if (queue == null || ride.getCurrentMatchIndex() >= queue.size()) return;
        Driver target = queue.get(ride.getCurrentMatchIndex());

        // Stamp the pending driver on the ride — driver app filters on this
        ride.setPendingDriverId(target.getId());

        // Broadcast updated ride to ALL subscribers (driver app reads pendingDriverId)
        messaging.convertAndSend("/topic/rides", ride);

        // Also send to per-driver topic as a direct notification
        Map<String, Object> payload = new HashMap<>();
        payload.put("type", "RIDE_REQUEST");
        payload.put("ride", ride);
        payload.put("driverId", target.getId());
        messaging.convertAndSend("/topic/driver/" + target.getId(), payload);
    }

    public void broadcastRide(Ride ride) {
        messaging.convertAndSend("/topic/rides", ride);
    }

    public void broadcastDrivers() {
        messaging.convertAndSend("/topic/drivers", driverService.getAllDrivers());
    }
}
