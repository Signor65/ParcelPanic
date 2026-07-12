# Parcel Panic

## Game Design and Technical Specification

**Genre:** Competitive cooperative platformer  
**Platform:** Desktop web browsers  
**Players:** Eight players, divided into two teams of four  
**Match length:** Approximately 8–10 minutes  
**Visual style:** Colourful 2D side-view cartoon or pixel art  
**Primary mode:** Deliver more packages than the opposing team  
**Working tagline:** _Eight players. Two couriers. Absolutely no coordination._

---

## 1. High-Level Concept

Two delivery companies are competing to complete as many deliveries as possible during one chaotic shift.

Each four-player team controls a single courier:

| Player   | Input                             |
| -------- | --------------------------------- |
| Player 1 | Move left                         |
| Player 2 | Move right                        |
| Player 3 | Jump                              |
| Player 4 | Interact, pick up, place or throw |

The couriers collect parcels from a shared dispatch depot and deliver them to customers around a compact city level.

Packages differ in weight, fragility, shape and value. Teams must cross roads, ride lifts, operate pedestrian crossings, use shortcuts, avoid traffic and decide when to carry, place, throw or temporarily store packages.

The opposing team is visible in the same world. Teams can race for packages, steal dropped parcels, shove one another and interfere with deliveries, but combat remains secondary to movement and coordination.

The team completing the most deliveries wins. Package condition, delivery speed and special objectives provide tie-breakers and bonus points.

---

## 2. Design Pillars

### 2.1 One simple responsibility per player

Every player understands their role immediately. Nobody needs to learn a complex control scheme.

The difficulty comes from coordinating four simple actions, not remembering rules.

### 2.2 Failure should be funny and recoverable

A badly timed jump might:

- Launch the courier into traffic.
- Drop a cake beneath a moving bus.
- Throw a parcel into the opposing team.
- Miss the lift as its doors close.
- Knock both couriers off a platform.

These failures should cost a few seconds rather than ending the round.

### 2.3 Strategic decisions must emerge from simple inputs

The game should support meaningful decisions despite having only four controls:

- Carry the parcel or leave it somewhere safe.
- Wait for the traffic light or risk crossing.
- Throw a parcel across a hazard.
- Use the slower safe route or dangerous shortcut.
- Deliver a nearby cheap parcel or pursue a distant express parcel.
- Interfere with the opponent or concentrate on delivery.
- Use a trolley for multiple parcels or travel quickly on foot.

### 2.4 The match should remain readable

There are only two player characters on screen, despite eight human players. This keeps the action understandable and makes the game much easier to render and synchronize than a conventional eight-character multiplayer game.

### 2.5 Rounds should produce stories

Players should finish a match discussing specific moments:

- “You jumped directly into the truck.”
- “We left the cake at the crossing and they stole it.”
- “The fridge survived being thrown from the roof.”
- “We were winning until rush hour started.”

---

## 3. Match Structure

A complete match consists of four shifts.

Each shift lasts **90 seconds**, followed by a short results screen.

Because there are four controls, control assignments rotate after every shift. Across one match, every player controls every action exactly once.

### Example rotation

| Shift | Player A | Player B | Player C | Player D |
| ----- | -------- | -------- | -------- | -------- |
| 1     | Left     | Right    | Jump     | Action   |
| 2     | Action   | Left     | Right    | Jump     |
| 3     | Jump     | Action   | Left     | Right    |
| 4     | Right    | Jump     | Action   | Left     |

Both teams rotate independently using the same pattern.

### Match timeline

1. Players join using a private room code.
2. Host starts the match once eight players are ready.
3. Teams and initial controls are assigned.
4. A ten-second introduction shows each player’s control.
5. Shift 1 begins.
6. Shift results and control rotation appear.
7. Shifts 2–4 introduce progressively stronger modifiers.
8. Final results show deliveries, condition score and individual comedy statistics.

### Suggested escalation

#### Shift 1: Normal service

- Moderate traffic.
- Basic package types.
- All routes available.
- No weather.

#### Shift 2: Lunch rush

- More pedestrians.
- Delivery doors open and close.
- Food packages appear.
- Buses stop at selected locations.

#### Shift 3: Bad weather

- Rain reduces traction.
- Wind affects thrown packages.
- Fragile parcels become more valuable.
- Traffic braking distances increase.

#### Shift 4: Rush-hour finale

- Heavy traffic.
- Express parcels appear frequently.
- High-value golden parcel.
- Shortcuts activate.
- Deliveries count normally, but condition bonuses are doubled.

---

## 4. Core Gameplay Loop

The moment-to-moment loop is:

1. Review the parcels available at the dispatch depot.
2. Move to a parcel.
3. Pick it up.
4. Identify its destination.
5. Choose a route.
6. Navigate hazards while carrying it.
7. Place or throw it when tactically useful.
8. Reach the correct delivery zone.
9. Press the action input to complete delivery.
10. Return to the depot or collect another available parcel.

The depot continuously generates contracts so players rarely wait for work.

Both teams use the same package pool. A parcel belongs to whichever team successfully delivers it, regardless of which team originally picked it up.

This creates natural competition without needing elaborate weapons or character abilities.

---

## 5. Character Controls

### 5.1 Left and right

Left and right are held inputs.

The courier accelerates rather than instantly reaching maximum speed. This creates momentum and gives the two movement players enough influence to fight over direction.

| Inputs                              | Result                      |
| ----------------------------------- | --------------------------- |
| Left only                           | Accelerate left             |
| Right only                          | Accelerate right            |
| Neither                             | Gradually slow down         |
| Both                                | Strong braking and skidding |
| Opposite input while moving quickly | Turn slowly with a skid     |

When both inputs are held, the courier should visibly brace or skid. This turns disagreement into a useful emergency brake.

### 5.2 Jump

Jump is edge-triggered rather than continuously activated.

Recommended accessibility features:

- 100–120 ms coyote time.
- 100–120 ms jump buffering.
- Slightly reduced air control.
- Short landing recovery only after severe falls.

Holding jump does not produce repeated jumping. The player must release and press again.

### 5.3 Action

The action input is context-sensitive.

#### When the courier is empty-handed

A press attempts the following actions in priority order:

1. Pick up a nearby parcel.
2. Activate an environmental object.
3. Push a pedestrian-crossing button.
4. Grab a trolley.
5. Shove the opposing courier.
6. Perform a useless flailing animation.

#### While carrying a parcel

- **Quick press:** Place the parcel gently.
- **Hold for 350–900 ms and release:** Throw the parcel.
- **Press inside the correct delivery zone:** Deliver the parcel.
- **Press near a trolley or locker:** Place the parcel inside it.

The throw direction follows the courier’s facing direction. Throw force is based on hold duration.

A small charge indicator appears over the parcel while preparing a throw.

### 5.4 Interaction resolution

Contextual action must be deterministic. The server should evaluate interactable targets using:

1. Explicit priority.
2. Distance.
3. Whether the object is in front of the courier.
4. Stable object identifier as a final tie-breaker.

This prevents different clients from selecting different objects.

---

## 6. Package System

Each package is represented by a data-driven definition.

```ts
export interface PackageDefinition {
  id: string;
  displayName: string;
  size: "small" | "medium" | "large";
  weight: number;
  baseDeliveryValue: number;
  fragility: number;
  movementSpeedMultiplier: number;
  jumpMultiplier: number;
  canBeThrown: boolean;
  specialBehaviour?: PackageBehaviour;
}
```

### 6.1 Package lifecycle

```text
Queued
  ↓
AtDepot
  ↓
Carried
  ↓
Grounded ↔ Carried
  ↓
Delivered

Thrown → Grounded
Damaged → Grounded or Carried
Destroyed → Respawning
```

### 6.2 Initial package types

#### Standard box

- Normal speed.
- Normal jump height.
- Can be placed or thrown.
- Moderate score.
- Intended as the baseline parcel.

#### Envelope

- No meaningful movement penalty.
- Can be thrown a long distance.
- Low score.
- Easily blown by wind.
- Useful for quick nearby deliveries.

#### Heavy crate

- Reduces speed and acceleration.
- Severely reduces jump height.
- Cannot be thrown far.
- High score.
- May require ramps, lifts or a trolley.

#### Fragile cake

- Moderate speed penalty.
- Loses condition after impacts.
- High condition bonus.
- Visually deforms as damage increases.
- Car collisions almost completely destroy it.

#### Long package

- Extends in front of and behind the courier.
- Catches on narrow doorways.
- Rotates slightly during jumping.
- Difficult to carry on lifts or through alleys.

#### Live animal crate

- Occasionally shifts its weight.
- Briefly changes movement acceleration.
- Makes noise near danger.
- High-value but unpredictable.

#### Refrigerated parcel

- Contains a temperature timer.
- Must be delivered quickly.
- Can be placed in refrigerated lockers to pause the timer.

#### Golden express parcel

- Appears once during the final shift.
- Counts as two completed deliveries.
- Visible to everyone.
- Broadcasts its destination immediately.
- Can be stolen whenever dropped.

### 6.3 Package condition

Condition ranges from 0 to 100.

Damage is calculated from:

- Landing velocity.
- Vehicle impacts.
- Throw impacts.
- Environmental hazards.
- Being crushed by doors or lifts.
- Remaining exposed to weather.

A damaged package can usually still be delivered. This prevents one mistake from making the remaining journey pointless.

| Condition | Grade        | Tie-breaker value |
| --------- | ------------ | ----------------: |
| 90–100    | Pristine     |              100% |
| 70–89     | Acceptable   |               75% |
| 40–69     | Questionable |               40% |
| 1–39      | Catastrophic |               10% |
| 0         | Destroyed    |    Cannot deliver |

The primary scoreboard counts deliveries. Package value and condition only break ties and provide secondary rankings.

---

## 7. Strategic Package Placement

Picking up and putting down packages should be central to the game rather than an incidental feature.

### 7.1 Safe zones

Certain areas prevent parcels from being pushed or stolen:

- The team’s temporary loading shelf.
- Refrigerated lockers.
- Marked parcel benches.
- The interior of a stopped bus.
- Delivery-building reception desks.

Safe zones should be limited and deliberately positioned away from the fastest route.

### 7.2 Curb strategy

A courier carrying a fragile or heavy parcel may leave it at the curb, cross the road to press the pedestrian button, then return for the parcel.

This is safer but gives the opposing team an opportunity to steal it.

### 7.3 Throwing across hazards

Teams can throw parcels:

- Across a busy road.
- Onto a moving lift.
- Through an open warehouse window.
- Over a fence.
- Onto a trolley.
- Toward a delivery zone.

A successful throw saves time. A bad throw damages the parcel or gives it to the opponent.

### 7.4 Parcel lockers

Neutral lockers can hold one package.

A package placed inside is protected for approximately five seconds. Afterward, either team can remove it.

Lockers enable temporary route planning without creating permanent hiding places.

### 7.5 Delivery trolleys

A trolley can hold two or three parcels.

While attached:

- Movement acceleration is reduced.
- Maximum speed is slightly lower.
- Jumping disconnects the courier from the trolley.
- The trolley continues rolling briefly.
- Vehicle impacts can scatter its contents.

The action player attaches or detaches the trolley and loads parcels.

A trolley supports a riskier strategy: move several parcels toward one district, leave them near several customers, then complete the deliveries individually.

---

## 8. Road Crossing System

Roads should be the game’s signature environmental hazard.

### 8.1 Traffic lanes

Each road contains one or more independently controlled lanes.

Vehicles follow deterministic server-side schedules with limited random variation:

- Cars.
- Delivery vans.
- Buses.
- Motorcycles.
- Slow trucks.
- Emergency vehicles.

Players should always receive a warning before a high-speed vehicle reaches the crossing:

- Headlights appear.
- A horn sounds.
- The edge of the screen flashes.
- Road markings vibrate subtly.

### 8.2 Vehicle collision

A vehicle collision:

- Knocks the courier into a ragdoll-like tumble.
- Forces the courier to drop the carried parcel.
- Damages the parcel.
- Stuns the courier for approximately one second.
- Returns the courier to the nearest safe pavement after severe collisions.

There should be no lives or permanent death.

### 8.3 Pedestrian crossings

The action player can press a crossing button.

The crossing follows a readable sequence:

1. Button is pressed.
2. Existing traffic clears.
3. Traffic light turns red.
4. Crossing becomes safe for several seconds.
5. Warning signal begins.
6. Traffic resumes.

The delay prevents the button from becoming an instant “disable traffic” ability.

### 8.4 Crossing options

Every major road should offer at least two routes.

#### Safe route

- Wait for pedestrian crossing.
- Use footbridge.
- Use subway tunnel.
- Ride a bus.
- Longer but reliable.

#### Dangerous route

- Run through traffic.
- Jump onto or over vehicles.
- Throw the parcel across first.
- Use gaps between traffic waves.
- Faster but likely to cause damage.

### 8.5 Traffic exploitation

Skilled teams may use traffic constructively:

- Throw a durable parcel onto a slow truck.
- Ride on top of a bus.
- Allow a vehicle to push a trolley downhill.
- Use a traffic collision to launch a light envelope.
- Block the opposing courier with an abandoned trolley.

These should be emergent opportunities rather than mandatory mechanics.

---

## 9. Competitive Interaction

The teams need meaningful interaction without turning the game into a fighting game.

### 9.1 Body collision

Couriers collide and push each other slightly.

A faster courier has more pushing force. A courier carrying a heavy package has greater stability.

### 9.2 Shove

When empty-handed, the action player can shove the opposing courier.

Properties:

- Short range.
- Brief cooldown.
- No direct damage.
- Stronger when used while moving.
- Causes the opponent to drop a parcel only when the shove is sufficiently forceful.
- Cannot be used repeatedly while the opponent is recovering.

### 9.3 Parcel theft

Any grounded parcel can be picked up by either team unless it is temporarily protected in a safe zone.

A stolen parcel retains:

- Destination.
- Remaining timer.
- Current condition.
- Existing damage.

This avoids tracking team ownership and keeps the objective clear.

### 9.4 Interference without hard blocking

Avoid mechanics that let one team permanently prevent the other from playing.

Do not include:

- Long stuns.
- Permanent traps.
- Package destruction by intentional attacks.
- Spawn camping.
- Weapons with repeated knockback.
- Locked delivery zones.

Interference should create a brief advantage, not remove a team from the shift.

---

## 10. Initial Level: Main Street

The first level should be one continuous side-view city district approximately four to five screen widths across.

Each client’s camera follows its own courier. The opposing courier is displayed normally when nearby and represented on the minimap when farther away.

### Suggested layout

```text
Apartments
    │
[West Shops] -- [Road A] -- [Central Depot] -- [Road B] -- [Offices]
                     │
                 Underpass
                     │
                Warehouse
```

### Main Street locations

#### Central depot

- Shared parcel conveyor.
- Package preview board.
- Two loading shelves.
- Trolley spawn.
- Elevated platform creating a useful jump route.

#### West shops

- Several close, low-value destinations.
- Awning platforms.
- Alley shortcut.
- Food-delivery locations.

#### Road A

- One-way fast traffic.
- Pedestrian crossing.
- Bus stop.
- Overhead sign that can be used as a platform.

#### Apartments

- Lift with opening and closing doors.
- Stair route.
- Balcony delivery.
- Parcel chute usable by small packages.

#### Road B

- Two-way traffic.
- Slower but denser than Road A.
- Footbridge safe route.
- Construction barriers that occasionally move.

#### Offices

- Revolving door.
- Reception desk.
- Timed office lift.
- Express deliveries worth more condition points.

#### Warehouse

- Conveyor belts.
- Forklift hazards.
- Heavy-package destinations.
- Shortcut connecting the outer ends of the level.

### Level design rule

Every destination should support at least two approaches:

- One obvious and reliable route.
- One faster route requiring coordination or throwing.

---

## 11. Scoring and Victory Conditions

The large scoreboard displays:

```text
BLUE DELIVERIES: 7
RED DELIVERIES: 6
```

The winning team is determined by:

1. Number of successful deliveries.
2. Total package condition score.
3. Total delivery value.
4. Fastest individual delivery.
5. Sudden-death parcel if still tied.

### Suggested scoring data

```ts
export interface DeliveryResult {
  teamId: string;
  packageId: string;
  packageType: string;
  condition: number;
  elapsedSeconds: number;
  baseValue: number;
  speedBonus: number;
  conditionBonus: number;
}
```

Do not display complicated arithmetic during the match. Present detailed scoring only between shifts.

### Individual comedy statistics

These do not affect the winner:

- Most unnecessary jumps.
- Longest time holding left.
- Longest time holding right.
- Most traffic collisions.
- Most parcel damage.
- Best throw.
- Most parcels stolen.
- Most packages immediately dropped.
- Most time spent facing the wrong direction.
- Most effective emergency braking.
- Least useful input of the shift.

---

## 12. Modifiers and Alternate Modes

Build the standard mode first. Add modifiers only after the core delivery loop feels good.

### Low-cost modifiers

#### Slippery streets

Lower ground friction and longer stopping distance.

#### Rush hour

Increase vehicle frequency.

#### Strong wind

Apply horizontal forces to airborne couriers and light packages.

#### Fragile frenzy

Most generated packages have high fragility.

#### Heavy haul

More crates and trolley-focused contracts.

#### Door malfunction

Lift and building doors open on irregular schedules.

#### Opposite day

The visual labels for left and right are temporarily swapped between shifts, but the underlying player assignments remain explicit.

#### Package surplus

Packages spawn more quickly than teams can reasonably deliver them.

#### Express shift

Every package has a timer, and destinations are closer.

### Alternate modes

#### Golden Parcel

Only one parcel exists. Delivering it causes it to respawn at the depot with a new destination.

#### Relay Route

A package must pass through two checkpoints before delivery.

#### Warehouse War

No traffic. Focus on conveyors, forklifts, lifts and moving platforms.

#### Sudden Death

First successful delivery wins.

---

## 13. User Interface

### 13.1 Personal control display

Every player sees a large persistent indicator:

```text
YOUR CONTROL
JUMP
```

The indicator should include:

- Input key.
- Action name.
- Team colour.
- Animated feedback whenever pressed.

### 13.2 Team input monitor

```text
← LEFT     RIGHT →     JUMP     ACTION
   ●          ○          ●         ○
```

This helps players understand why the courier is behaving strangely.

### 13.3 Package display

While carrying a parcel, show:

- Destination icon.
- Distance arrow.
- Condition.
- Timer when applicable.
- Package-specific warning.

Do not rely solely on destination text. Use distinct icons and building colours.

### 13.4 Minimap

The minimap shows:

- Both couriers.
- Depot.
- Carried package destination.
- Golden parcel.
- Available trolleys.
- Active road crossings.

Avoid showing every grounded parcel, which would create clutter.

### 13.5 Accessibility

Include:

- Colour-blind-safe team patterns in addition to colour.
- Remappable keyboard input.
- Reduced camera shake.
- Separate music and effects volume.
- High-contrast destination indicators.
- Option to disable screen flashes.
- Text labels alongside icons.

---

## 14. Recommended Technical Stack

### Client

- TypeScript.
- Phaser.
- Vite.
- HTML/CSS overlay for lobby and menus.
- Phaser canvas for gameplay.
- Vitest for unit tests.
- Playwright for multiplayer browser tests.

### Server

- Node.js.
- TypeScript.
- Colyseus.
- WebSocket transport.
- In-memory room state for the initial release.
- Structured logging.
- Optional PostgreSQL only for persistent statistics.

### Level editor

Use LDtk for:

- Collision rectangles.
- Spawn points.
- Delivery zones.
- Traffic paths.
- Crossing buttons.
- Lockers.
- Trolley spawns.
- Visual tile layers.

### Deployment

For the first version:

- Build the client as static files.
- Run one Node server process.
- Serve both behind HTTPS/WSS.
- Store active matches only in memory.
- Package the project with Docker.
- Use one deployment region close to most players.

A database, Redis and horizontal scaling are unnecessary for private matches during the prototype phase.

---

## 15. Repository Structure

Use a TypeScript monorepo.

```text
parcel-panic/
├── apps/
│   ├── client/
│   │   ├── src/
│   │   │   ├── scenes/
│   │   │   ├── rendering/
│   │   │   ├── input/
│   │   │   ├── networking/
│   │   │   ├── ui/
│   │   │   └── main.ts
│   │   └── public/
│   └── server/
│       └── src/
│           ├── rooms/
│           ├── matchmaking/
│           ├── security/
│           └── main.ts
├── packages/
│   ├── simulation/
│   │   └── src/
│   │       ├── GameSimulation.ts
│   │       ├── CourierSimulation.ts
│   │       ├── PackageSimulation.ts
│   │       ├── TrafficSimulation.ts
│   │       ├── collision/
│   │       └── constants.ts
│   ├── protocol/
│   │   └── src/
│   │       ├── messages.ts
│   │       ├── state.ts
│   │       └── enums.ts
│   ├── levels/
│   │   └── src/
│   │       ├── loader.ts
│   │       └── validation.ts
│   └── config/
├── assets/
│   ├── source/
│   ├── generated/
│   ├── runtime/
│   └── manifests/
├── levels/
│   └── main-street.ldtk
├── scripts/
│   ├── build-assets.ts
│   ├── validate-levels.ts
│   └── simulate-match.ts
├── tests/
│   ├── simulation/
│   ├── server/
│   └── browser/
├── .claude/
│   ├── agents/
│   ├── skills/
│   └── settings.json
├── CLAUDE.md
├── GAME_DESIGN.md
├── PROMPTS.md
├── package.json
└── pnpm-workspace.yaml
```

The important architectural rule is that gameplay simulation must not live inside Phaser scenes.

Phaser renders the current game state. The shared simulation package determines what actually happens.

---

## 16. Authoritative Game Simulation

The server owns the canonical world.

Clients send intentions, not positions.

### Client message

```ts
export type InputAction = "left" | "right" | "jump" | "action";

export interface InputChangedMessage {
  action: InputAction;
  pressed: boolean;
  sequence: number;
  clientTimeMs: number;
}
```

The server validates that the sender currently owns the specified action.

A client assigned to jump cannot submit left or action input.

### Server simulation

Use:

- Fixed simulation rate: 60 updates per second.
- Network state updates: approximately 20 per second.
- Accumulator-based fixed timestep.
- Maximum catch-up steps to prevent a stalled room from spiralling.
- Server monotonic clock.
- Seeded random generator per match.

### Combined team input

```ts
export interface TeamInputState {
  left: boolean;
  right: boolean;
  jumpPressedThisTick: boolean;
  actionPressedThisTick: boolean;
  actionReleasedThisTick: boolean;
  actionHeldDurationMs: number;
}
```

The room maps four connected players onto these fields.

The simulation never needs to know which physical key was used. It only receives semantic actions.

---

## 17. Physics Model

Do not attempt full realistic physics.

The authoritative server should use a small shared physics implementation so server and prediction code can run without a rendering engine.

### Courier physics

Represent each courier as an axis-aligned capsule or rectangle.

```ts
export interface CourierBody {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  width: number;
  height: number;
  grounded: boolean;
  facing: -1 | 1;
  stunnedUntilTick: number;
}
```

Resolve movement separately by axis:

1. Apply horizontal acceleration.
2. Apply friction or braking.
3. Apply gravity.
4. Move horizontally and resolve static collisions.
5. Move vertically and resolve static collisions.
6. Apply moving-platform displacement.
7. Evaluate triggers and hazards.

### Package physics

Packages should not require arbitrary rigid-body rotation.

Use a controlled state machine:

- Carried packages follow a fixed hand anchor.
- Placed packages use simple gravity and AABB collision.
- Thrown packages use velocity, gravity and limited bounce.
- Long packages may use a larger rectangular collision box.
- Visual rotation can be calculated from velocity without affecting collision.

### Traffic physics

Vehicles follow server-defined paths.

```ts
interface VehicleState {
  id: string;
  laneId: string;
  pathProgress: number;
  speed: number;
  collisionWidth: number;
  collisionHeight: number;
  type: VehicleType;
}
```

Vehicles should not respond physically to courier collisions. They continue along their path while applying an impulse to the courier and package.

---

## 18. Client Prediction and Reconciliation

Input latency is unusually important because each player controls only one action.

### Prediction approach

Each client stores:

- Its own current input.
- The last known inputs from teammates.
- The latest authoritative courier state.
- Unacknowledged local inputs.

The client predicts its team courier using the shared simulation package.

When an authoritative snapshot arrives:

1. Compare predicted and authoritative positions.
2. Correct immediately when the error is large.
3. Smooth small errors over several frames.
4. Reapply unacknowledged local inputs.

The opposing courier can use ordinary interpolation without prediction.

### Visual responsiveness

Immediately show local feedback even before server confirmation:

- Light up the input indicator.
- Play a button press sound.
- Begin the jump anticipation animation.
- Display the throw charge meter.
- Animate the crossing button being targeted.

Do not confirm actual world changes until the server does.

---

## 19. Synchronized State

Only synchronize data clients need to render or display.

### Match state

```ts
interface MatchState {
  phase: MatchPhase;
  shiftNumber: number;
  remainingTimeMs: number;
  randomSeed: number;
  blueDeliveries: number;
  redDeliveries: number;
}
```

### Courier state

```ts
interface NetworkCourierState {
  teamId: string;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  facing: number;
  animation: CourierAnimation;
  carriedPackageId?: string;
  stunned: boolean;
}
```

### Package state

```ts
interface NetworkPackageState {
  id: string;
  definitionId: string;
  lifecycleState: PackageState;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  condition: number;
  destinationId: string;
  carriedByTeamId?: string;
}
```

Use transient messages rather than synchronized state for events such as:

- Horn sound.
- Package impact.
- Delivery celebration.
- Screen shake.
- Courier shout.
- Confetti.
- Statistical event.

---

## 20. Lobby and Matchmaking

### Private lobby flow

1. Player enters a nickname.
2. Player selects create or join.
3. Creating produces a six-character room code.
4. Joining requires the room code.
5. Host can move players between teams.
6. Players mark themselves ready.
7. Match starts when both teams contain four players.

### Room settings

The host may select:

- Level.
- Match duration.
- Number of shifts.
- Enabled modifiers.
- Friendly shove enabled or disabled.
- Spectators allowed.
- Public or private listing.

For the first release, keep the lobby private and avoid account creation.

### Reconnection

Reserve a disconnected player’s seat for approximately 30 seconds.

During that period:

- Their current input is released.
- A simple assist bot controls the missing action.
- The player can rejoin using a reconnection token.

### Missing-player assist

The assist bot should be intentionally mediocre.

Examples:

- Jump bot jumps when approaching a wall or road obstacle.
- Left/right bot moves toward the current package destination.
- Action bot picks up nearby packages and delivers inside valid zones.

The bot should keep the game functional without outperforming human teams.

---

## 21. Asset Strategy

Claude Code is effective at creating and managing an asset pipeline, generating SVGs and procedural graphics, writing conversion scripts and invoking local command-line tools. It should not be treated as a native bitmap illustration tool.

Use a layered asset strategy.

### Phase 1: Code-generated placeholders

Begin with:

- Coloured rectangles.
- Basic SVG characters.
- SVG packages.
- CSS lobby UI.
- Geometric road tiles.
- Programmatic shadows and particles.

Example Claude Code request:

```text
Create a temporary courier sprite as a layered SVG with separate groups for
body, head, arms, legs, hat and carried package. Use a 64x96 viewBox and keep
all colours defined as CSS variables so we can recolour it by team.
```

### Phase 2: Existing asset packs

Use licence-compatible asset packs for temporary:

- UI icons.
- Vehicles.
- Road tiles.
- Environmental props.
- Sound effects.

Maintain an asset licence manifest:

```json
{
  "source": "Asset provider",
  "pack": "Pack name",
  "license": "Licence",
  "sourceUrl": "Recorded source URL",
  "files": ["assets/runtime/ui/package-icon.png"]
}
```

### Phase 3: AI-generated visual bases

Use an image-generation service to create:

- Character concepts.
- Vehicles.
- Building facades.
- Package designs.
- Background props.
- UI illustrations.

Do not ask an image model to produce complete animation sheets in one step. Generate a strong base character and animate it separately.

Recommended prompt structure:

```text
2D side-view game sprite of a frantic delivery courier, full body, facing
right, clean readable silhouette, oversized cap and satchel, flat cartoon
shading, no outline details smaller than 3 pixels, isolated on transparent
background, neutral standing pose, designed for a 96-pixel-tall game sprite.
```

### Phase 4: Human cleanup and animation

Use Aseprite for:

- Pixel cleanup.
- Palette normalization.
- Sprite animation.
- Animation tags.
- Pivot verification.
- Sprite-sheet export.

### Asset pipeline

```text
assets/source/
    courier-blue.aseprite
    courier-red.aseprite
    vehicles.aseprite

        ↓ scripts/build-assets.ts

assets/runtime/
    courier-blue.png
    courier-blue.json
    courier-red.png
    courier-red.json
    vehicles.png
    vehicles.json
```

The build script should:

1. Validate source filenames.
2. Invoke Aseprite CLI.
3. Export sprite sheets and metadata.
4. Copy static images.
5. Generate a runtime asset manifest.
6. Reject duplicate asset keys.
7. Report oversized textures.
8. Fail the build when required animation tags are missing.

### Animation scope

The courier only needs:

- Idle.
- Run.
- Skid.
- Jump anticipation.
- Airborne.
- Land.
- Carry idle.
- Carry run.
- Pick up.
- Place.
- Throw.
- Stunned.
- Celebrate.

Packages need almost no traditional animation. Use rotation, squash, particles and damage overlays.

---

## 22. Audio Strategy

Audio will contribute more to the humour than elaborate art.

### Required sound effects

- Footsteps.
- Skid.
- Jump effort.
- Landing.
- Parcel pickup.
- Gentle placement.
- Throw.
- Cardboard impact.
- Glass or cake damage.
- Vehicle horns.
- Traffic collision.
- Crossing signal.
- Lift bell.
- Delivery doorbell.
- Successful delivery.
- Parcel stolen.
- Shift countdown.
- Final whistle.

Use multiple variations for common sounds so repetition is less obvious.

Do not synchronize audio files over the network. Synchronize semantic events such as `vehicleImpact`, then let each client play the appropriate local sound.

---

## 23. Claude Code Project Setup

Create a root `CLAUDE.md` before substantive implementation.

Use it for:

- Architecture decisions.
- Coding standards.
- Commands.
- Testing rules.
- Scope controls.
- Networking constraints.

Use focused agents rather than asking one session to repeatedly inspect the entire repository.

Recommended agents:

- `simulation-reviewer`
- `network-reviewer`
- `level-validator`
- `test-engineer`
- `asset-pipeline-engineer`

Recommended skills:

- `/implement-simulation-feature`
- `/review-network-message`
- `/add-package-type`
- `/add-level-entity`
- `/run-eight-client-test`
- `/prepare-playtest-build`

Use hooks to enforce cheap automatic checks:

- Run formatting after TypeScript edits.
- Run lint on changed source files.
- Run protocol tests after protocol changes.
- Run simulation tests after simulation changes.
- Validate LDtk data after level changes.
- Reject oversized generated assets.

---

## 24. Development Milestones

### Milestone 1: Offline control prototype

Run everything locally in one browser.

```text
Blue: A, D, W, S
Red:  Left, Right, Up, Down
```

Deliverables:

- Two couriers.
- Running and jumping.
- One basic road.
- One package type.
- Pickup, placement and delivery.
- Local score.
- Temporary geometry.

### Milestone 2: Package vertical slice

Add:

- Standard box.
- Heavy crate.
- Fragile cake.
- Throw charging.
- Package damage.
- Destination indicators.
- Shared package pool.
- Parcel theft.
- Delivery statistics.

### Milestone 3: Main Street mechanics

Add:

- Depot conveyor.
- Two roads.
- Traffic lights.
- Crossing button.
- Footbridge.
- Lift.
- Trolley.
- Four delivery destinations.
- Minimap.

### Milestone 4: Multiplayer room

Add:

- Colyseus room.
- Eight-player capacity.
- Room codes.
- Team assignment.
- Control assignment.
- Input validation.
- Authoritative simulation.
- State synchronization.
- Reconnection.

### Milestone 5: Prediction and polish

Add:

- Client prediction.
- Reconciliation.
- Remote interpolation.
- Input feedback.
- Camera effects.
- Audio.
- Courier animation.
- Better UI.

### Milestone 6: Full match structure

Add:

- Four shifts.
- Control rotation.
- Modifier escalation.
- Shift summaries.
- Final results.
- Sudden-death tie-breaker.
- Comedy statistics.

### Milestone 7: Deployment and playtesting

Add:

- Docker build.
- Production WebSocket configuration.
- Structured logging.
- Basic room metrics.
- Error reporting.
- Automated eight-client connection test.
- Latency and packet-loss testing.

Do not begin a second level until Milestone 7 is stable.

---

## 25. Testing Strategy

### Unit tests

Test:

- Acceleration and braking.
- Simultaneous left and right.
- Coyote time.
- Jump buffering.
- Pickup priority.
- Place versus throw input.
- Package collision damage.
- Vehicle impacts.
- Delivery validation.
- Package theft.
- Control rotation.
- Scoring tie-breakers.
- Reconnection seat reservation.

### Deterministic replay tests

Record:

- Match seed.
- Initial state.
- Ordered input events.
- Tick numbers.

Replay the same events and verify the final state hash.

### Fake-client room tests

Start one room and connect eight programmatic clients.

Verify:

- The ninth player is rejected or becomes a spectator.
- Each player receives one control.
- Invalid actions are rejected.
- Controls rotate correctly.
- A disconnected player can reclaim the same seat.
- Scores cannot be submitted directly by clients.

### Browser tests

Use Playwright to:

- Open eight browser contexts.
- Join the same room code.
- Start a match.
- Submit inputs.
- Verify both teams see the same scores.
- Disconnect and reconnect one context.
- Complete a delivery.

### Network simulation

Test at:

- 20 ms latency.
- 80 ms latency.
- 150 ms latency.
- 2% packet loss.
- Short disconnections.
- Uneven latency between teammates.

---

## 26. Security and Validation

The server must validate:

- Room membership.
- Current match phase.
- Team assignment.
- Control ownership.
- Input message rate.
- Sequence ordering.
- Nickname length and characters.
- Host-only settings.
- Delivery-zone validity.
- Package proximity.
- Interaction cooldowns.

Clients must never submit:

- Courier position.
- Package position.
- Damage values.
- Delivery success.
- Score.
- Timer values.
- Current control assignment.

Those values are calculated by the server.

---

## 27. Performance Targets

Target:

- 60 frames per second on ordinary laptops.
- 60 simulation ticks per second.
- 20 network patches per second.
- Fewer than 50 dynamic gameplay entities in the initial level.
- Fewer than 20 active vehicles.
- Two authoritative courier bodies.
- Fewer than 15 active packages.
- Initial compressed client download below approximately 15 MB.
- One match room contained in one Node process.

Profile before optimizing.

Likely pressure points:

- Excessive synchronized state.
- Too many particles.
- Large uncompressed textures.
- Repeated object allocation during simulation.
- Client correction jitter.
- Browser-tab throttling during multi-client tests.

---

## 28. Scope Controls

Do not include in the first release:

- User accounts.
- Persistent progression.
- Cosmetic shops.
- Matchmaking rankings.
- Mobile touch controls.
- More than one polished level.
- Procedural level generation.
- Full rigid-body physics.
- Voice chat.
- Dedicated combat abilities.
- Complex NPC pathfinding.
- User-generated levels.
- Replay video rendering.
- Multiple simultaneous couriers per team.

---

## 29. Recommended First Playable Build

The first meaningful build should contain:

- Eight local keyboard inputs.
- Two couriers.
- One screen-sized level.
- One road with three vehicles.
- One pedestrian button.
- One depot.
- Two destinations.
- Standard and fragile packages.
- Pickup, place and throw.
- Package stealing.
- Delivery count.
- A 90-second timer.
- One control rotation.

Use geometric placeholder assets.

The key playtest questions are:

1. Is controlling only one action still engaging?
2. Is disagreement between left and right funny or merely frustrating?
3. Does the action player have too much influence?
4. Is carrying a package strategically different from travelling empty-handed?
5. Is stealing parcels enjoyable?
6. Are traffic collisions readable?
7. Can a losing team recover?
8. Does control rotation materially change the experience?

Do not invest heavily in final art until these questions have positive answers.

---

## 30. Recommended Implementation Order

1. Prove two shared-control couriers locally.
2. Prove package placement and road-crossing strategy.
3. Prove direct competition and stealing.
4. Add the authoritative multiplayer server.
5. Add prediction and reconnection.
6. Add match rotation and modifiers.
7. Replace placeholder assets gradually.

The most important technical decision is separating deterministic game simulation from Phaser rendering.

The most important production decision is refusing to create polished assets before the local eight-input prototype is demonstrably fun.
