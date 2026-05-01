# 🚗 RideShare — Real-Time Ride Sharing Simulation

A full-stack, real-time ride-sharing application built with **Java Spring Boot** and **React**, simulating 20 drivers in **Dehradun, India** navigating actual road networks via the **Mapbox Directions API**.

> **Rider App** (port 3000) lets you request rides, track your driver in real-time, and watch them follow the actual streets to your pickup. **Driver App** (port 3001) lets you view the fleet, accept/reject ride requests, and monitor driver statuses.

---

## 📸 Architecture Overview

```
┌──────────────┐    WebSocket (STOMP/SockJS)    ┌──────────────────┐
│  Rider App   │◄──────────────────────────────►│                  │
│  React:3000  │         REST API               │  Spring Boot     │
└──────────────┘◄──────────────────────────────►│  Backend :8080   │
                                                │                  │
┌──────────────┐    WebSocket (STOMP/SockJS)    │  - RideService   │
│  Driver App  │◄──────────────────────────────►│  - DriverService │
│  React:3001  │         REST API               │  - Simulation    │
└──────────────┘◄──────────────────────────────►│  - Matching      │
                                                └──────────────────┘
```

## 🔧 Tech Stack

| Layer        | Technology                                          |
|-------------|-----------------------------------------------------|
| **Backend** | Java 17, Spring Boot 3.2, WebSocket (STOMP/SockJS) |
| **Frontend**| React 18, react-map-gl, Mapbox GL JS               |
| **Routing** | Mapbox Directions API (real road geometries)        |
| **Build**   | Maven (backend), npm/Create React App (frontends)   |
| **Data**    | In-memory ConcurrentHashMap (no database needed)    |

---

## 🚀 How to Run

### Prerequisites
- Java 17+
- Node.js 16+
- A [Mapbox Access Token](https://account.mapbox.com/)

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/upesnavneet/rideshare-system.git
   cd rideshare-system
   ```

2. **Configure Mapbox Token**
   
   Create `.env` files in both frontend apps:
   ```bash
   # rider-app/.env
   PORT=3000
   REACT_APP_MAPBOX_TOKEN=your_mapbox_token_here

   # driver-app/.env
   PORT=3001
   REACT_APP_MAPBOX_TOKEN=your_mapbox_token_here
   ```

3. **Start Backend**
   ```bash
   cd backend
   ./mvnw spring-boot:run      # Linux/Mac
   .\mvnw.cmd spring-boot:run  # Windows
   ```

4. **Start Rider App**
   ```bash
   cd rider-app
   npm install
   npm start
   ```

5. **Start Driver App**
   ```bash
   cd driver-app
   npm install
   npm start
   ```

6. Open **http://localhost:3000** (Rider) and **http://localhost:3001** (Driver)

---

## 🔄 How It Works

### Ride Lifecycle

```
REQUESTED ──► ACCEPTED ──► STARTED ──► COMPLETED
    │              │            │
    │  (matching)  │ (driving)  │ (trip)
    ▼              ▼            ▼
 Find best     Driver goes   Driver goes
  driver       to pickup     to destination
```

1. **Rider requests a ride** — selects pickup & destination on the Rider App.
2. **Matching engine ranks drivers** — uses fairness-based scoring (distance + idle time + ride history).
3. **Best driver is auto-assigned** — the Rider App fetches real road routes from Mapbox and sends them to the backend.
4. **Driver follows the road** — the `SimulationService` ticks every 2 seconds, popping coordinates off the route path to animate the driver along actual streets.
5. **Real-time sync** — both apps receive live updates via WebSocket. The rider sees the driver moving on their map in real-time.

---

## 🏗️ OOP Concepts Implemented

This project extensively demonstrates Object-Oriented Programming principles across its Java backend:

### 1. Abstraction

**File:** [`User.java`](backend/src/main/java/com/rideshare/model/User.java)

The `User` class is declared `abstract` — it cannot be instantiated directly. It defines the common blueprint (`id`, `name`, `phone`) and declares an abstract method `getRole()` that every subclass must implement.

```java
public abstract class User {
    protected String id;
    protected String name;
    protected String phone;

    public abstract String getRole();  // Subclasses MUST define this
}
```

**File:** [`MatchingStrategy.java`](backend/src/main/java/com/rideshare/strategy/MatchingStrategy.java)

The `MatchingStrategy` interface abstracts the concept of "how to rank drivers for a ride" — callers don't need to know the internal algorithm.

```java
public interface MatchingStrategy {
    List<Driver> rankDrivers(List<Driver> availableDrivers, Ride ride);
}
```

---

### 2. Inheritance

**Files:** [`Driver.java`](backend/src/main/java/com/rideshare/model/Driver.java), [`Rider.java`](backend/src/main/java/com/rideshare/model/Rider.java)

Both `Driver` and `Rider` **extend** the abstract `User` class, inheriting common fields (`id`, `name`, `phone`) and adding their own specialized attributes.

```
         ┌──────────────┐
         │  User (abs)  │  ← Base class with id, name, phone
         │  getRole()   │
         └──────┬───────┘
                │
        ┌───────┴────────┐
        │                │
  ┌─────▼─────┐   ┌─────▼─────┐
  │   Driver   │   │   Rider   │
  │ location   │   │ currentId │
  │ status     │   └───────────┘
  │ ridesCount │
  └────────────┘
```

```java
public class Driver extends User {
    public Driver(String id, String name, String phone, Location location) {
        super(id, name, phone);  // Calls parent constructor
        // ...
    }

    @Override
    public String getRole() { return "DRIVER"; }
}
```

---

### 3. Polymorphism

**Files:** [`MatchingService.java`](backend/src/main/java/com/rideshare/service/MatchingService.java), [`FairnessBasedStrategy.java`](backend/src/main/java/com/rideshare/strategy/FairnessBasedStrategy.java), [`NearestDriverStrategy.java`](backend/src/main/java/com/rideshare/strategy/NearestDriverStrategy.java)

The `MatchingService` uses **runtime polymorphism** — it holds references to both `FairnessBasedStrategy` and `NearestDriverStrategy`, but calls them through the common `MatchingStrategy` interface. The actual algorithm executed depends on which concrete object is referenced at runtime.

```java
// MatchingService.java — Polymorphic dispatch
public List<Driver> rankDrivers(List<Driver> available, Ride ride, String strategy) {
    MatchingStrategy s = "nearest".equals(strategy) ? nearestStrategy : fairnessStrategy;
    return s.rankDrivers(available, ride);  // Same method call, different behavior!
}
```

**Method Overriding** — Both `Driver.getRole()` and `Rider.getRole()` override the abstract `User.getRole()`:
```java
// Driver.java
@Override public String getRole() { return "DRIVER"; }

// Rider.java  
@Override public String getRole() { return "RIDER"; }
```

**Constructor Overloading** — `Location` provides multiple constructors:
```java
public Location() {}                                    // Default
public Location(double lat, double lng) { ... }         // Coordinates only
public Location(double lat, double lng, String name) {} // Full
```

---

### 4. Encapsulation

**All model classes** use `private` fields with `public` getters/setters, protecting internal state:

```java
// Driver.java
private Location location;      // Private field
private Status status;           // Cannot be accessed directly

public Location getLocation() { return location; }      // Controlled read
public void setLocation(Location location) { ... }      // Controlled write
```

**Thread-safe encapsulation** — the `Driver` class hides its concurrency lock behind clean methods:

```java
@JsonIgnore  // Hidden from API responses
private final AtomicBoolean busy = new AtomicBoolean(false);

public boolean tryLock() { return busy.compareAndSet(false, true); }
public void unlock() { busy.set(false); }
```

External code can only interact with the lock via `tryLock()` / `unlock()` — the `AtomicBoolean` implementation detail is completely hidden.

---

### 5. Strategy Design Pattern

**Files:** [`MatchingStrategy.java`](backend/src/main/java/com/rideshare/strategy/MatchingStrategy.java) → [`FairnessBasedStrategy.java`](backend/src/main/java/com/rideshare/strategy/FairnessBasedStrategy.java), [`NearestDriverStrategy.java`](backend/src/main/java/com/rideshare/strategy/NearestDriverStrategy.java)

A classic GoF **Strategy Pattern** — the matching algorithm is decoupled from the service that uses it:

```
┌────────────────────┐         ┌─────────────────────┐
│  MatchingService   │────────►│  «interface»        │
│                    │         │  MatchingStrategy    │
│  rankDrivers()     │         │  + rankDrivers()     │
└────────────────────┘         └──────────┬──────────┘
                                          │
                               ┌──────────┴──────────┐
                               │                     │
                    ┌──────────▼───────┐  ┌──────────▼───────┐
                    │ FairnessBased    │  │ NearestDriver    │
                    │ Strategy         │  │ Strategy         │
                    │                  │  │                  │
                    │ Score = 0.5*dist │  │ Sort by distance │
                    │ + 0.3*idle       │  │ to pickup        │
                    │ + 0.2*rides      │  │                  │
                    └──────────────────┘  └──────────────────┘
```

- **`FairnessBasedStrategy`** — Weighted scoring that balances proximity (50%), idle time (30%), and ride history (20%).
- **`NearestDriverStrategy`** — Simple distance-based sorting.

New strategies can be added by simply creating a new class that implements `MatchingStrategy` — **zero changes** to existing code (Open/Closed Principle).

---

### 6. Composition

The `Ride` model **composes** `Location` objects rather than inheriting from them:

```java
public class Ride {
    private Location pickup;              // HAS-A Location
    private Location destination;         // HAS-A Location
    private List<Location> routeToPickup; // HAS-A list of Locations
}
```

The `Driver` model composes `Location` for position tracking:
```java
public class Driver extends User {
    private Location location;            // HAS-A current position
    private List<Location> currentPath;   // HAS-A navigation path
}
```

---

### 7. Enum Types

Both `Driver` and `Ride` use **enums** to define a finite set of valid states, ensuring type-safe status management:

```java
// Driver.java
public enum Status { IDLE, ON_RIDE, GOING_TO_PICKUP }

// Ride.java
public enum Status { REQUESTED, ACCEPTED, STARTED, COMPLETED, CANCELLED }
```

---

### Summary Table

| OOP Concept        | Where It's Used                                           |
|--------------------|------------------------------------------------------------|
| **Abstraction**    | `User` (abstract class), `MatchingStrategy` (interface)    |
| **Inheritance**    | `Driver extends User`, `Rider extends User`                |
| **Polymorphism**   | `MatchingStrategy` dispatched at runtime, `getRole()` overrides, `Location` constructor overloading |
| **Encapsulation**  | Private fields + getters/setters, `@JsonIgnore` on `AtomicBoolean` lock |
| **Strategy Pattern** | `FairnessBasedStrategy`, `NearestDriverStrategy` implementing `MatchingStrategy` |
| **Composition**    | `Ride` HAS-A `Location`, `Driver` HAS-A `Location` + path |
| **Enums**          | `Driver.Status`, `Ride.Status` for state machines          |

---

## 📁 Project Structure

```
rideshare-system/
├── backend/                          # Spring Boot Backend
│   └── src/main/java/com/rideshare/
│       ├── model/
│       │   ├── User.java             # Abstract base class
│       │   ├── Driver.java           # Inherits User
│       │   ├── Rider.java            # Inherits User
│       │   ├── Ride.java             # Ride entity
│       │   └── Location.java         # GPS coordinate model
│       ├── controller/
│       │   ├── RideController.java   # REST API for rides
│       │   └── DriverController.java # REST API for drivers
│       ├── service/
│       │   ├── RideService.java      # Core ride logic
│       │   ├── DriverService.java    # Driver management & movement
│       │   ├── MatchingService.java  # Polymorphic strategy selector
│       │   └── SimulationService.java# 2-second tick engine
│       ├── strategy/
│       │   ├── MatchingStrategy.java # Interface (abstraction)
│       │   ├── FairnessBasedStrategy.java
│       │   └── NearestDriverStrategy.java
│       └── config/
│           ├── WebSocketConfig.java
│           └── CorsConfig.java
├── rider-app/                        # React Rider Frontend
│   └── src/
│       ├── App.js                    # Main UI + auto-accept logic
│       ├── useWebSocket.js           # WebSocket hook
│       └── index.css                 # Dark theme styles
├── driver-app/                       # React Driver Frontend
│   └── src/
│       ├── App.js                    # Fleet management UI
│       ├── useWebSocket.js           # WebSocket hook
│       └── index.css                 # Dark theme styles
├── start-all.bat                     # Windows launcher
└── start-all.sh                      # Linux/Mac launcher
```

---

## 📜 License

MIT
