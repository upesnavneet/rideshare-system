package com.rideshare.strategy;

import com.rideshare.model.Driver;
import com.rideshare.model.Ride;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Component("nearestDriver")
public class NearestDriverStrategy implements MatchingStrategy {

    @Override
    public List<Driver> rankDrivers(List<Driver> availableDrivers, Ride ride) {
        return availableDrivers.stream()
                .sorted(Comparator.comparingDouble(d ->
                        d.getLocation().distanceTo(ride.getPickup())))
                .collect(Collectors.toList());
    }
}
