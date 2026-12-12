// Shared tuning values for Emberwick: layout, floors, palette, costs.

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 800;
export const HUD_HEIGHT = 72;
export const TILE_SIZE = 46;

export const VIEWPORT = {
  x: 0,
  y: HUD_HEIGHT,
  width: LOGICAL_WIDTH,
  height: LOGICAL_HEIGHT - HUD_HEIGHT,
};

export const SEALS_PER_FLOOR = 3;
export const TOTAL_FLOORS = 3;

export const FLOORS = [
  { name: "The Sunken Stacks", cols: 21, rows: 15, wraithCount: 2, flameDrainPerSecond: 0.82 },
  { name: "The Tide Galleries", cols: 27, rows: 19, wraithCount: 3, flameDrainPerSecond: 0.95 },
  { name: "The Drowned Nave", cols: 33, rows: 23, wraithCount: 4, flameDrainPerSecond: 1.08 },
];

export const PLAYER_SPEED_CELLS = 7.2;
export const DASH_SPEED_MULTIPLIER = 1.55;
export const DASH_FLAME_PER_SECOND = 5.5;
export const WRAITH_BASE_SPEED = 2.05;
export const WRAITH_SPEED_PER_FLOOR = 0.28;
export const WRAITH_FLAME_PENALTY = 18;
export const WRAITH_TIME_PENALTY_SECONDS = 8;
export const WRAITH_VISION_RANGE = 3.3;
export const WRAITH_CATCH_RANGE = 2.35;
export const WRAITH_VISION_HALF_ANGLE = 0.62;
export const INVULNERABLE_SECONDS = 2.0;

export const FLAME_MAX = 100;
export const BRAZIER_REFILL = 46;
export const BRAZIER_REKINDLE_SECONDS = 25;

export const BELL_COOLDOWN_SECONDS = 6;
export const BELL_REVEAL_RADIUS = 8;
export const BELL_POINTER_SECONDS = 4.5;
export const LANTERN_REVEAL_RADIUS = 3.2;

export const DIRECTIONS = {
  north: { name: "north", x: 0, y: -1, opposite: "south" },
  east: { name: "east", x: 1, y: 0, opposite: "west" },
  south: { name: "south", x: 0, y: 1, opposite: "north" },
  west: { name: "west", x: -1, y: 0, opposite: "east" },
};
export const DIRECTION_LIST = [DIRECTIONS.north, DIRECTIONS.east, DIRECTIONS.south, DIRECTIONS.west];

export const COLORS = {
  ink: "#f3e9d2",
  inkDim: "#b9cdd0",
  inkFaint: "#7fa3a8",
  panel: "rgba(6, 30, 38, 0.92)",
  panelEdge: "#2a5f6b",
  hudBar: "#06222b",
  hudEdge: "#1d4a55",
  floorLight: "#14424e",
  floorDark: "#0f3540",
  floorUnexplored: "#0b2831",
  waterSheen: "rgba(127, 224, 232, 0.10)",
  wallBody: "#2c5a66",
  wallTop: "#4d8694",
  wallFace: "#173a44",
  wallShadow: "rgba(0, 0, 0, 0.42)",
  amber: "#ffb347",
  amberBright: "#ffd166",
  flameCore: "#fff3c4",
  emberRed: "#ff7a4d",
  cyan: "#7fe0e8",
  cyanPale: "#c9f4f7",
  doorGold: "#fff0b8",
  danger: "#ff5a4d",
  good: "#9fe8b0",
};

export const MEDAL_CATALOG = [
  "First Descent",
  "Seal Keeper",
  "Bell Ringer",
  "Swift Wick",
  "Bright Keeper",
  "Untouched",
  "Cartographer",
  "Ember Hoarder",
  "Dash Dancer",
  "Tide Walker",
  "Dawn Bringer",
  "Legend of the Archive",
];
