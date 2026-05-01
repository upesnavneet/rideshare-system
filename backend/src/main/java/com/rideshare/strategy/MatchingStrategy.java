package com.rideshare.strategy;

import com.rideshare.model.Driver;
import com.rideshare.model.Ride;
import java.util.List;

public interface MatchingStrategy {
    List<Driver> rankDrivers(List<Driver> availableDrivers, Ride ride);
}
