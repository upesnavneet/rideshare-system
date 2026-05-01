package com.rideshare.model;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

public class Driver extends User {
    public enum Status { IDLE, ON_RIDE, GOING_TO_PICKUP }

    private Location location;
    private Status status;
    private int ridesCompleted;
    private long idleSinceMs;
    private String currentRideId;
    private String avatarColor;
    private List<Location> currentPath;

    @JsonIgnore
    private final AtomicBoolean busy = new AtomicBoolean(false);

    public Driver(String id, String name, String phone, Location location) {
        super(id, name, phone);
        this.location = location;
        this.status = Status.IDLE;
        this.ridesCompleted = 0;
        this.idleSinceMs = Instant.now().toEpochMilli();
    }

    @Override
    public String getRole() { return "DRIVER"; }

    // Thread-safe lock attempt
    public boolean tryLock() { return busy.compareAndSet(false, true); }
    public void unlock() { busy.set(false); }

    public Location getLocation() { return location; }
    public void setLocation(Location location) { this.location = location; }

    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }

    public int getRidesCompleted() { return ridesCompleted; }
    public void incrementRidesCompleted() { this.ridesCompleted++; }

    public long getIdleSinceMs() { return idleSinceMs; }
    public void setIdleSinceMs(long idleSinceMs) { this.idleSinceMs = idleSinceMs; }

    public long getIdleTimeSeconds() {
        return (Instant.now().toEpochMilli() - idleSinceMs) / 1000;
    }

    public String getCurrentRideId() { return currentRideId; }
    public void setCurrentRideId(String currentRideId) { this.currentRideId = currentRideId; }

    public String getAvatarColor() { return avatarColor; }
    public void setAvatarColor(String avatarColor) { this.avatarColor = avatarColor; }

    public List<Location> getCurrentPath() { return currentPath; }
    public void setCurrentPath(List<Location> currentPath) { this.currentPath = currentPath; }
}
