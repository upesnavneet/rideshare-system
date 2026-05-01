package com.rideshare.controller;

import com.rideshare.model.Location;
import com.rideshare.model.Ride;
import com.rideshare.service.RideService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Collection;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/rides")
public class RideController {

    @Autowired
    private RideService rideService;

    @GetMapping
    public Collection<Ride> getAllRides() {
        return rideService.getAllRides();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Ride> getRide(@PathVariable String id) {
        Ride r = rideService.getRide(id);
        return r != null ? ResponseEntity.ok(r) : ResponseEntity.notFound().build();
    }

    @PostMapping("/request")
    public ResponseEntity<Ride> requestRide(@RequestBody Map<String, Object> body) {
        try {
            String riderId = (String) body.get("riderId");
            String riderName = (String) body.getOrDefault("riderName", "Anonymous");

            @SuppressWarnings("unchecked")
            Map<String, Object> pickupMap = (Map<String, Object>) body.get("pickup");
            @SuppressWarnings("unchecked")
            Map<String, Object> destMap = (Map<String, Object>) body.get("destination");

            Location pickup = new Location(
                    toDouble(pickupMap.get("lat")),
                    toDouble(pickupMap.get("lng")),
                    pickupMap.getOrDefault("name", "Pickup").toString()
            );
            Location dest = new Location(
                    toDouble(destMap.get("lat")),
                    toDouble(destMap.get("lng")),
                    destMap.getOrDefault("name", "Destination").toString()
            );

            Ride ride = rideService.createRide(riderId, riderName, pickup, dest);
            return ResponseEntity.ok(ride);
        } catch (Exception e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @PostMapping("/{rideId}/accept")
    public ResponseEntity<Ride> acceptRide(@PathVariable String rideId,
                                            @RequestBody Map<String, Object> body) {
        String driverId = (String) body.get("driverId");

        List<Location> routeToPickup = parsePath((List<?>) body.get("routeToPickup"));
        List<Location> routeToDestination = parsePath((List<?>) body.get("routeToDestination"));

        Ride ride = rideService.acceptRide(rideId, driverId, routeToPickup, routeToDestination);
        return ride != null ? ResponseEntity.ok(ride) : ResponseEntity.badRequest().build();
    }

    private List<Location> parsePath(List<?> rawPath) {
        if (rawPath == null) return null;
        List<Location> path = new java.util.ArrayList<>();
        for (Object item : rawPath) {
            if (item instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> map = (Map<String, Object>) item;
                double lat = toDouble(map.get("lat"));
                double lng = toDouble(map.get("lng"));
                path.add(new Location(lat, lng));
            }
        }
        return path;
    }

    @PostMapping("/{rideId}/reject")
    public ResponseEntity<Ride> rejectRide(@PathVariable String rideId,
                                            @RequestBody Map<String, String> body) {
        String driverId = body.get("driverId");
        Ride ride = rideService.rejectRide(rideId, driverId);
        return ride != null ? ResponseEntity.ok(ride) : ResponseEntity.badRequest().build();
    }

    private double toDouble(Object val) {
        if (val instanceof Number) return ((Number) val).doubleValue();
        return Double.parseDouble(val.toString());
    }
}
