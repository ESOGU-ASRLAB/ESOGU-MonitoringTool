/*
 * The four IFARLAB cells share a physical layout and run four programs.
 * The fence plates identify each program by name and station number.
 *
 *   pickPlace     the original cell (IfarlabTasks.js)
 *   screwdriving  north cell, part screwed on the table (WindowUsecaseTasks.js)
 *   inspection    north-east cell, both door faces (DualDoorInspectionTasks.js)
 *   door          east cell, fitting fixed to the car door (DoorFasteningTasks.js)
 */
export const CELL_SCENARIOS = Object.freeze({
  pickPlace: Object.freeze({
    number: 1,
    title: 'Pick & Place',
  }),
  screwdriving: Object.freeze({
    number: 2,
    title: 'Screwdriving',
  }),
  inspection: Object.freeze({
    number: 3,
    title: 'Door Inspection',
  }),
  door: Object.freeze({
    number: 4,
    title: 'Assembly',
  }),
});
