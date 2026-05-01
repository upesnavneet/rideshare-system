package com.rideshare.model;

public class Rider extends User {
    private String currentRideId;

    public Rider(String id, String name, String phone) {
        super(id, name, phone);
    }

    @Override
    public String getRole() { return "RIDER"; }

    public String getCurrentRideId() { return currentRideId; }
    public void setCurrentRideId(String currentRideId) { this.currentRideId = currentRideId; }
}
