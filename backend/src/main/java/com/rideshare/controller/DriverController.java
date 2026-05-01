package com.rideshare.controller;

import com.rideshare.model.Driver;
import com.rideshare.service.DriverService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Collection;

@RestController
@RequestMapping("/api/drivers")
public class DriverController {

    @Autowired
    private DriverService driverService;

    @GetMapping
    public Collection<Driver> getAllDrivers() {
        return driverService.getAllDrivers();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Driver> getDriver(@PathVariable String id) {
        Driver d = driverService.getDriver(id);
        return d != null ? ResponseEntity.ok(d) : ResponseEntity.notFound().build();
    }
}
