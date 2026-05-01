package com.rideshare.model;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class Ride {
    public enum Status { REQUESTED, ACCEPTED, STARTED, COMPLETED, CANCELLED }

    private String id;
    private String riderId;
    private String riderName;
    private String driverId;
    private String pendingDriverId; // driver currently being asked
    private Location pickup;
    private Location destination;
    private List<Location> routeToPickup;
    private List<Location> routeToDestination;
    private Status status;
    private long createdAt;
    private long acceptedAt;
    private long startedAt;
    private long completedAt;
    private double fare;
    private List<String> rejectedDriverIds = new ArrayList<>();
    private int currentMatchIndex = 0;

    public Ride(String id, String riderId, String riderName, Location pickup, Location destination) {
        this.id = id;
        this.riderId = riderId;
        this.riderName = riderName;
        this.pickup = pickup;
        this.destination = destination;
        this.status = Status.REQUESTED;
        this.createdAt = Instant.now().toEpochMilli();
        this.fare = Math.round((pickup.distanceTo(destination) * 15 + 30) * 10.0) / 10.0;
    }

    public Ride() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getRiderId() { return riderId; }
    public void setRiderId(String riderId) { this.riderId = riderId; }

    public String getRiderName() { return riderName; }
    public void setRiderName(String riderName) { this.riderName = riderName; }

    public String getDriverId() { return driverId; }
    public void setDriverId(String driverId) { this.driverId = driverId; }

    public String getPendingDriverId() { return pendingDriverId; }
    public void setPendingDriverId(String pendingDriverId) { this.pendingDriverId = pendingDriverId; }

    public Location getPickup() { return pickup; }
    public void setPickup(Location pickup) { this.pickup = pickup; }

    public Location getDestination() { return destination; }
    public void setDestination(Location destination) { this.destination = destination; }

    public List<Location> getRouteToPickup() { return routeToPickup; }
    public void setRouteToPickup(List<Location> routeToPickup) { this.routeToPickup = routeToPickup; }

    public List<Location> getRouteToDestination() { return routeToDestination; }
    public void setRouteToDestination(List<Location> routeToDestination) { this.routeToDestination = routeToDestination; }

    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }

    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }

    public long getAcceptedAt() { return acceptedAt; }
    public void setAcceptedAt(long acceptedAt) { this.acceptedAt = acceptedAt; }

    public long getStartedAt() { return startedAt; }
    public void setStartedAt(long startedAt) { this.startedAt = startedAt; }

    public long getCompletedAt() { return completedAt; }
    public void setCompletedAt(long completedAt) { this.completedAt = completedAt; }

    public double getFare() { return fare; }
    public void setFare(double fare) { this.fare = fare; }

    public List<String> getRejectedDriverIds() { return rejectedDriverIds; }
    public void addRejectedDriver(String driverId) { this.rejectedDriverIds.add(driverId); }

    public int getCurrentMatchIndex() { return currentMatchIndex; }
    public void setCurrentMatchIndex(int currentMatchIndex) { this.currentMatchIndex = currentMatchIndex; }
    public void incrementMatchIndex() { this.currentMatchIndex++; }
}
