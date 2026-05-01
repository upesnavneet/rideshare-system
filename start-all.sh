#!/bin/bash
echo "============================================"
echo " RideShare System - Startup"
echo "============================================"
echo ""
echo "Starting Spring Boot backend..."
cd backend && ./mvnw spring-boot:run &
sleep 8

echo "Starting Rider App on port 3000..."
cd ../rider-app && npm start &
sleep 3

echo "Starting Driver App on port 3001..."
cd ../driver-app && npm start &

echo ""
echo "============================================"
echo " Rider App  -> http://localhost:3000"
echo " Driver App -> http://localhost:3001"
echo " Backend    -> http://localhost:8080"
echo "============================================"
