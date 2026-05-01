package com.rideshare.service;

import com.rideshare.model.Driver;
import com.rideshare.model.Ride;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.Collection;

@Service
public class SimulationService {

    @Autowired
    private DriverService driverService;

    @Autowired
    private RideService rideService;

    @Autowired
    private SimpMessagingTemplate messaging;

    /**
     * Every 2 seconds: move idle drivers randomly,
     * move GOING_TO_PICKUP drivers toward pickup,
     * move ON_RIDE drivers toward destination.
     */
    @Scheduled(fixedDelay = 2000)
    public void tick() {
        Collection<Driver> drivers = driverService.getAllDrivers();
        boolean changed = false;

        for (Driver driver : drivers) {
            switch (driver.getStatus()) {
                case IDLE -> {
                    driverService.randomMove(driver);
                    changed = true;
                }
                case GOING_TO_PICKUP -> {
                    String rideId = driver.getCurrentRideId();
                    if (rideId != null) {
                        Ride ride = rideService.getRide(rideId);
                        if (ride != null) {
                            boolean arrived = driverService.followPath(driver);
                            changed = true;
                            if (arrived) {
                                rideService.startRide(rideId);
                            }
                        }
                    }
                }
                case ON_RIDE -> {
                    String rideId = driver.getCurrentRideId();
                    if (rideId != null) {
                        Ride ride = rideService.getRide(rideId);
                        if (ride != null && ride.getStatus() == Ride.Status.STARTED) {
                            boolean arrived = driverService.followPath(driver);
                            changed = true;
                            if (arrived) {
                                rideService.completeRide(rideId);
                            }
                        }
                    }
                }
            }
        }

        if (changed) {
            messaging.convertAndSend("/topic/drivers", drivers);
        }
    }
}
