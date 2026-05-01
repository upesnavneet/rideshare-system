package com.rideshare.service;

import com.rideshare.model.Driver;
import com.rideshare.model.Ride;
import com.rideshare.strategy.FairnessBasedStrategy;
import com.rideshare.strategy.MatchingStrategy;
import com.rideshare.strategy.NearestDriverStrategy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class MatchingService {

    private final FairnessBasedStrategy fairnessStrategy;
    private final NearestDriverStrategy nearestStrategy;

    @Autowired
    public MatchingService(FairnessBasedStrategy fairnessStrategy,
                           NearestDriverStrategy nearestStrategy) {
        this.fairnessStrategy = fairnessStrategy;
        this.nearestStrategy = nearestStrategy;
    }

    /**
     * Returns ranked list of available drivers for a ride.
     * Uses FairnessBasedStrategy as primary, falls back to Nearest.
     */
    public List<Driver> rankDrivers(List<Driver> available, Ride ride, String strategy) {
        MatchingStrategy s = "nearest".equals(strategy) ? nearestStrategy : fairnessStrategy;
        return s.rankDrivers(available, ride);
    }
}
