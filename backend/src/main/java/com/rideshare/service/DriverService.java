package com.rideshare.service;

import com.rideshare.model.Driver;
import com.rideshare.model.Location;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Singleton Driver Manager — holds all driver state in-memory.
 */
@Service
public class DriverService {

    private static final double DEHRADUN_LAT = 30.3165;
    private static final double DEHRADUN_LNG = 78.0322;
    private static final double SPREAD = 0.05; // ~5km spread

    private final Map<String, Driver> drivers = new ConcurrentHashMap<>();

    private static final String[] NAMES = {
        "Rahul Sharma","Amit Verma","Suresh Kumar","Deepak Singh","Vikas Yadav",
        "Rohit Gupta","Ajay Pandey","Manoj Tiwari","Sanjay Rawat","Nitin Chauhan",
        "Pradeep Joshi","Ravi Bisht","Arun Negi","Mukesh Bhatt","Saurabh Rana",
        "Ankit Dobhal","Himanshu Arya","Gaurav Saini","Pankaj Thakur","Dinesh Uniyal"
    };

    private static final String[] COLORS = {
        "#FF6B6B","#4ECDC4","#45B7D1","#96CEB4","#FFEAA7",
        "#DDA0DD","#98D8C8","#F7DC6F","#BB8FCE","#85C1E9",
        "#F8C471","#82E0AA","#F1948A","#AED6F1","#A9DFBF",
        "#FAD7A0","#D2B4DE","#A3E4D7","#FDEBD0","#D5DBDB"
    };

    @PostConstruct
    public void initDrivers() {
        Random rand = new Random(42);
        for (int i = 0; i < 20; i++) {
            String id = "driver-" + (i + 1);
            double lat = DEHRADUN_LAT + (rand.nextDouble() - 0.5) * SPREAD * 2;
            double lng = DEHRADUN_LNG + (rand.nextDouble() - 0.5) * SPREAD * 2;
            Driver d = new Driver(id, NAMES[i], "+91-98" + String.format("%08d", i * 11111), new Location(lat, lng));
            d.setAvatarColor(COLORS[i]);
            drivers.put(id, d);
        }
    }

    public Collection<Driver> getAllDrivers() {
        return drivers.values();
    }

    public Driver getDriver(String id) {
        return drivers.get(id);
    }

    public List<Driver> getAvailableDrivers() {
        List<Driver> list = new ArrayList<>();
        for (Driver d : drivers.values()) {
            if (d.getStatus() == Driver.Status.IDLE) {
                list.add(d);
            }
        }
        return list;
    }

    /**
     * Follow the driver's current path. Returns true if reached the end.
     */
    public boolean followPath(Driver driver) {
        List<Location> path = driver.getCurrentPath();
        if (path == null || path.isEmpty()) {
            return true;
        }

        // We shift points off the array. If the next point is very close, we just jump to it.
        // In a real app we'd interpolate, but for this simulation popping points works fine
        // as Mapbox returns very dense geometries.
        Location target = path.remove(0);
        driver.setLocation(target);

        if (path.isEmpty()) {
            driver.setCurrentPath(null);
            return true;
        }
        return false;
    }

    /**
     * Idle drivers stay still now to save Mapbox API limits.
     */
    public void randomMove(Driver driver) {
        // Disabled to prevent rate limiting
    }
}
