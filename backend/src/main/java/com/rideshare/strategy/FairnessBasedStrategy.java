package com.rideshare.strategy;

import com.rideshare.model.Driver;
import com.rideshare.model.Ride;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Fairness-based strategy: balances distance, idle time, and rides completed.
 * Score = 0.5 * normalized_distance + 0.3 * (1 - normalized_idle) + 0.2 * normalized_rides
 * Lower score = better candidate.
 */
@Component("fairnessDriver")
public class FairnessBasedStrategy implements MatchingStrategy {

    @Override
    public List<Driver> rankDrivers(List<Driver> availableDrivers, Ride ride) {
        if (availableDrivers.isEmpty()) return availableDrivers;

        double maxDist = availableDrivers.stream()
                .mapToDouble(d -> d.getLocation().distanceTo(ride.getPickup()))
                .max().orElse(1);
        double maxIdle = availableDrivers.stream()
                .mapToDouble(Driver::getIdleTimeSeconds)
                .max().orElse(1);
        double maxRides = availableDrivers.stream()
                .mapToDouble(Driver::getRidesCompleted)
                .max().orElse(1);

        return availableDrivers.stream()
                .sorted(Comparator.comparingDouble(d -> {
                    double dist = d.getLocation().distanceTo(ride.getPickup());
                    double normDist = maxDist > 0 ? dist / maxDist : 0;
                    double normIdle = maxIdle > 0 ? d.getIdleTimeSeconds() / maxIdle : 0;
                    double normRides = maxRides > 0 ? d.getRidesCompleted() / maxRides : 0;
                    // Prefer: close distance, long idle, fewer rides
                    return 0.5 * normDist + 0.3 * (1 - normIdle) + 0.2 * normRides;
                }))
                .collect(Collectors.toList());
    }
}
