import React from 'react';
import Drone from './Drone';
import { ACCENT } from './scenePalette';
import { busPose } from './busRoute';
import { DRONE_FLEET, DRONE_PATROLS } from './droneFleet';

export { DRONE_FLEET, DRONE_PATROLS };

// All in the gantries' signal yellow, the one yellow already in the hall.
const DRONE_COLOR = ACCENT.hazardAmber.color;

/*
 * The escort: a larger drone riding over the buses as they trade bays
 * (busRoute.js). It follows the graphite bus, and while that one is out in the
 * yard -- or up against the far wall, past z = -19 where the door heads are --
 * it switches to the other bus, so it is always over a moving vehicle rather
 * than parked in front of the signs.
 *
 * At its scale (3.4 m across, ~1.35 m half-height) it flies at 6.3 m: its
 * underside at ~4.95 m clears the gantry carriages' 4.90 m tops when a bus
 * runs down the corridor between the two cells, as well as the bus roofs.
 */
const followBus = (minZ) => (time) => {
  const graphite = busPose(true, time);
  if (graphite.visible && graphite.z >= minZ) return graphite;
  const forest = busPose(false, time);
  return forest.visible && forest.z >= minZ ? forest : graphite;
};

const ESCORT_FOLLOWERS = new Map(
  DRONE_FLEET
    .filter((drone) => drone.kind === 'escort')
    .map((drone) => [drone.id, followBus(drone.minZ)]),
);

export default function Drones({ show = true }) {
  if (!show) return null;

  return (
    <>
      {DRONE_FLEET.map((drone) => (
        <Drone
          key={drone.id}
          telemetryId={drone.id}
          {...drone}
          follow={drone.kind === 'escort' ? ESCORT_FOLLOWERS.get(drone.id) : undefined}
          color={DRONE_COLOR}
        />
      ))}
    </>
  );
}
