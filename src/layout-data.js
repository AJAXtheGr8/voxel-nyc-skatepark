// GENERATED at build time by scripts/fetch-osm.mjs from OpenStreetMap data.
// Build-time reference only; ships with the game. Do not edit by hand.
// Source: OpenStreetMap via Overpass API (build-time reference only)
// Skate-spot anchor: Laurelton Playground Skatepark (40.670266, -73.7364863)
// Fetched: 2026-12-25T16:10:39.992Z

export const META = {
  "source": "OpenStreetMap via Overpass API (build-time reference only)",
  "spot": {
    "name": "Laurelton Playground Skatepark",
    "lat": 40.670266,
    "lon": -73.7364863
  },
  "anchors": [
    {
      "name": "Laurelton Playground Skatepark",
      "lat": 40.670266,
      "lon": -73.7364863
    },
    {
      "name": "manhattan-dense-sample",
      "lat": 40.758,
      "lon": -73.9855
    }
  ],
  "counts": {
    "roadWays": 132,
    "buildings": 446,
    "spotElements": 512,
    "denseElements": 528
  },
  "offline": false,
  "fetchedAt": "2026-12-25T16:10:39.992Z"
};

// Block-scale constants derived from the reference schematic.
export const BLOCK = {
  "blockLengthM": 244,
  "blockWidthM": 79,
  "sidewalkWidthM": 5,
  "streetWidthM": {
    "local": 9,
    "avenue": 16
  },
  "roadWidthSamples": 132,
  "roadLengthM": {
    "median": 79.04085236163702,
    "p90": 427.9800172430535,
    "max": 888.006487390411
  },
  "buildingHeightM": {
    "median": 7.4,
    "max": 366
  }
};

// Real building footprints (meters, re-centered on their centroid cloud,
// height clamped to a playable range). park.js wraps these around the block.
export const FOOTPRINTS = [
  {
    "cx": -25.6,
    "cz": -244.1,
    "w": 106.4,
    "d": 94,
    "h": 8,
    "name": "One Astor Place"
  },
  {
    "cx": 51.5,
    "cz": -12.9,
    "w": 91.2,
    "d": 90.1,
    "h": 95,
    "name": "Morgan Stanley Building"
  },
  {
    "cx": -118,
    "cz": -293.1,
    "w": 112.9,
    "d": 78,
    "h": 81,
    "name": "Times Square Building"
  },
  {
    "cx": 35.9,
    "cz": -455.9,
    "w": 84.7,
    "d": 91.6,
    "h": 8,
    "name": "4 Times Square"
  },
  {
    "cx": 87.4,
    "cz": -298.3,
    "w": 84.7,
    "d": 86.9,
    "h": 18.7,
    "name": null
  },
  {
    "cx": -48,
    "cz": -320.5,
    "w": 84.4,
    "d": 84.1,
    "h": 8,
    "name": "1501 Broadway"
  },
  {
    "cx": 112.3,
    "cz": -228,
    "w": 88,
    "d": 75,
    "h": 8,
    "name": "Bertelsmann Building"
  },
  {
    "cx": -132.4,
    "cz": -90.9,
    "w": 79,
    "d": 81.1,
    "h": 95,
    "name": "The Torch"
  },
  {
    "cx": -76.3,
    "cz": -392.8,
    "w": 60.8,
    "d": 72.3,
    "h": 95,
    "name": "3 Times Square"
  },
  {
    "cx": 277.9,
    "cz": -315.3,
    "w": 61.9,
    "d": 76.4,
    "h": 95,
    "name": "Americas Tower"
  },
  {
    "cx": 41.6,
    "cz": -370.4,
    "w": 54.6,
    "d": 77.4,
    "h": 25,
    "name": null
  },
  {
    "cx": 95.1,
    "cz": -373.8,
    "w": 78,
    "d": 68.6,
    "h": 17.8,
    "name": "Saint Clare Catholic Academy"
  },
  {
    "cx": 262.4,
    "cz": -219.1,
    "w": 71.2,
    "d": 68.2,
    "h": 95,
    "name": "U.S. Trust Building"
  },
  {
    "cx": 233,
    "cz": -379.3,
    "w": 63.7,
    "d": 66,
    "h": 8,
    "name": "1155 Avenue of the Americas"
  },
  {
    "cx": -124.5,
    "cz": -362.6,
    "w": 73.4,
    "d": 81,
    "h": 23.6,
    "name": "Lyric Theatre"
  },
  {
    "cx": -16.2,
    "cz": -52,
    "w": 86.9,
    "d": 58.4,
    "h": 8,
    "name": "The Hotel Edison NYC"
  },
  {
    "cx": 213.2,
    "cz": -194.7,
    "w": 59.3,
    "d": 69.4,
    "h": 34.3,
    "name": "Church of Saint Mary the Virgin"
  },
  {
    "cx": 156.5,
    "cz": -141.6,
    "w": 69.6,
    "d": 54.4,
    "h": 8,
    "name": null
  },
  {
    "cx": 174.3,
    "cz": -97.4,
    "w": 57.2,
    "d": 50.3,
    "h": 95,
    "name": "20 Times Square"
  },
  {
    "cx": 220.1,
    "cz": -88,
    "w": 56.6,
    "d": 49.9,
    "h": 95,
    "name": "Hilton"
  },
  {
    "cx": -72.8,
    "cz": -51.2,
    "w": 55.4,
    "d": 49.3,
    "h": 61.9,
    "name": "Paramount Hotel"
  },
  {
    "cx": 140.8,
    "cz": -167.9,
    "w": 57.1,
    "d": 53.6,
    "h": 57.3,
    "name": null
  },
  {
    "cx": 225.8,
    "cz": -275,
    "w": 60.5,
    "d": 46.3,
    "h": 29.9,
    "name": "Jacqueline Kennedy Onassis High School"
  },
  {
    "cx": 21.2,
    "cz": -102.8,
    "w": 49.4,
    "d": 47.6,
    "h": 26.2,
    "name": "Lunt-Fontanne Theatre"
  },
  {
    "cx": 127.5,
    "cz": -50.1,
    "w": 40.8,
    "d": 66,
    "h": 8,
    "name": null
  },
  {
    "cx": -84.3,
    "cz": -111.1,
    "w": 51.8,
    "d": 62.3,
    "h": 19.6,
    "name": "Imperial Theatre"
  },
  {
    "cx": 186.4,
    "cz": -345.2,
    "w": 53,
    "d": 46.5,
    "h": 8,
    "name": "Tower 45"
  },
  {
    "cx": 143.7,
    "cz": -333.4,
    "w": 43.8,
    "d": 64.2,
    "h": 23.2,
    "name": "Hudson Theatre"
  },
  {
    "cx": -169.5,
    "cz": -235.6,
    "w": 47.5,
    "d": 45,
    "h": 24.7,
    "name": "St. James Theatre"
  },
  {
    "cx": -93.7,
    "cz": -219.1,
    "w": 44.9,
    "d": 44.9,
    "h": 21.9,
    "name": "Shubert Theatre"
  },
  {
    "cx": -158,
    "cz": -188.3,
    "w": 50.1,
    "d": 43.6,
    "h": 22.6,
    "name": "Majestic Theatre"
  },
  {
    "cx": 232.5,
    "cz": -129.8,
    "w": 46.7,
    "d": 44.4,
    "h": 95,
    "name": "Hotel Riu Plaza Manhattan Times Square"
  },
  {
    "cx": -50.5,
    "cz": -118.9,
    "w": 45.9,
    "d": 44.6,
    "h": 22.3,
    "name": "Richard Rodgers Theatre"
  },
  {
    "cx": 113.7,
    "cz": -337.1,
    "w": 45.6,
    "d": 43.6,
    "h": 8,
    "name": "Millennium Hotel Broadway Times Square"
  },
  {
    "cx": 47.8,
    "cz": -79.9,
    "w": 51.9,
    "d": 39.7,
    "h": 95,
    "name": null
  },
  {
    "cx": 86,
    "cz": -395.8,
    "w": 43,
    "d": 62.8,
    "h": 33.4,
    "name": null
  },
  {
    "cx": 198.4,
    "cz": -384.3,
    "w": 44.2,
    "d": 43,
    "h": 19.2,
    "name": "Belasco Theatre"
  },
  {
    "cx": 147.5,
    "cz": -448.4,
    "w": 45.4,
    "d": 42.9,
    "h": 35.4,
    "name": null
  },
  {
    "cx": -124.2,
    "cz": -204.2,
    "w": 42.8,
    "d": 41.4,
    "h": 20.9,
    "name": "Broadhurst Theatre"
  },
  {
    "cx": -134,
    "cz": -166.2,
    "w": 41.1,
    "d": 42.1,
    "h": 20.7,
    "name": "Bernard B. Jacobs Theatre"
  },
  {
    "cx": 0,
    "cz": 0,
    "w": 41.7,
    "d": 42,
    "h": 22.1,
    "name": "Barrymore Theatre"
  },
  {
    "cx": -166.5,
    "cz": -328.5,
    "w": 41.2,
    "d": 42,
    "h": 27.8,
    "name": "Todd Haimes Theatre"
  },
  {
    "cx": -80,
    "cz": -193.9,
    "w": 42.6,
    "d": 39,
    "h": 21,
    "name": "Booth Theatre"
  },
  {
    "cx": 139.2,
    "cz": -247.6,
    "w": 42.2,
    "d": 60.7,
    "h": 30.3,
    "name": "Lyceum Theatre"
  },
  {
    "cx": -108.6,
    "cz": -178.7,
    "w": 39.3,
    "d": 40.9,
    "h": 20.3,
    "name": "Gerald Schoenfeld Theatre"
  },
  {
    "cx": -84.8,
    "cz": -137.4,
    "w": 39.9,
    "d": 39,
    "h": 19.9,
    "name": "Music Box Theatre"
  },
  {
    "cx": 178.8,
    "cz": -282.5,
    "w": 39.1,
    "d": 39.5,
    "h": 8,
    "name": "Hyatt Centric Times Square"
  },
  {
    "cx": 130.4,
    "cz": -404.3,
    "w": 38.3,
    "d": 41.2,
    "h": 24,
    "name": "The Chatwal"
  },
  {
    "cx": 169.9,
    "cz": -369,
    "w": 40.1,
    "d": 40.4,
    "h": 49.3,
    "name": "AKA Times Square"
  },
  {
    "cx": 169.5,
    "cz": -426.8,
    "w": 35.9,
    "d": 42.1,
    "h": 52.6,
    "name": null
  },
  {
    "cx": 65.8,
    "cz": -450.5,
    "w": 46.7,
    "d": 34.2,
    "h": 21.5,
    "name": "Saint Clare Roman Catholic Church"
  },
  {
    "cx": 199.5,
    "cz": -259,
    "w": 35.6,
    "d": 38.5,
    "h": 65.8,
    "name": "The Muse New York"
  },
  {
    "cx": -177.4,
    "cz": -266.3,
    "w": 35.5,
    "d": 38.3,
    "h": 22.9,
    "name": null
  },
  {
    "cx": 183.1,
    "cz": -73.7,
    "w": 45.5,
    "d": 32.1,
    "h": 95,
    "name": "VOCO Times Square"
  },
  {
    "cx": -35.5,
    "cz": -71.8,
    "w": 35,
    "d": 38.1,
    "h": 26.6,
    "name": "Church of Scientology of New York"
  },
  {
    "cx": -143.1,
    "cz": -251.1,
    "w": 34.7,
    "d": 37,
    "h": 19.7,
    "name": "Helen Hayes Theatre"
  },
  {
    "cx": 152,
    "cz": -413.6,
    "w": 33.8,
    "d": 37.2,
    "h": 54.1,
    "name": null
  },
  {
    "cx": -110.3,
    "cz": -394.9,
    "w": 33.2,
    "d": 36.9,
    "h": 21.1,
    "name": "New Victory Theater"
  },
  {
    "cx": -153.7,
    "cz": -155.5,
    "w": 33.4,
    "d": 39.5,
    "h": 20.9,
    "name": "John Golden Theatre"
  },
  {
    "cx": -123.6,
    "cz": -261.1,
    "w": 32.3,
    "d": 36.6,
    "h": 41.1,
    "name": "Sardi's"
  },
  {
    "cx": 196.4,
    "cz": -165.1,
    "w": 30.9,
    "d": 34,
    "h": 46.6,
    "name": null
  },
  {
    "cx": 156.6,
    "cz": -271.5,
    "w": 31.6,
    "d": 34.2,
    "h": 51,
    "name": null
  },
  {
    "cx": -34.6,
    "cz": -433.5,
    "w": 27.5,
    "d": 46.2,
    "h": 8,
    "name": "One Times Square"
  },
  {
    "cx": 149.1,
    "cz": -356.8,
    "w": 30.6,
    "d": 35.3,
    "h": 70.2,
    "name": null
  },
  {
    "cx": 129.3,
    "cz": -310.9,
    "w": 28.9,
    "d": 34.7,
    "h": 12.4,
    "name": null
  },
  {
    "cx": -18.6,
    "cz": -81.3,
    "w": 28.5,
    "d": 34.5,
    "h": 8,
    "name": "SpringHill Suites"
  },
  {
    "cx": -5.2,
    "cz": -88.7,
    "w": 28.1,
    "d": 34.4,
    "h": 63.2,
    "name": null
  },
  {
    "cx": 174,
    "cz": -188,
    "w": 27.7,
    "d": 34,
    "h": 54.7,
    "name": null
  },
  {
    "cx": 55,
    "cz": -105.2,
    "w": 27.1,
    "d": 29.4,
    "h": 13.9,
    "name": null
  },
  {
    "cx": 63.1,
    "cz": -401.8,
    "w": 29.3,
    "d": 33.2,
    "h": 24.4,
    "name": "Casablanca Hotel"
  },
  {
    "cx": 80.4,
    "cz": -376.3,
    "w": 27.1,
    "d": 35.7,
    "h": 16.3,
    "name": null
  },
  {
    "cx": 197.6,
    "cz": -296.1,
    "w": 26.8,
    "d": 29.2,
    "h": 51.5,
    "name": "45 Times Square Hotel"
  },
  {
    "cx": 248.4,
    "cz": -322.6,
    "w": 29.4,
    "d": 32.5,
    "h": 46.1,
    "name": "Hotel St. James"
  },
  {
    "cx": 46.2,
    "cz": -128,
    "w": 30.2,
    "d": 27.8,
    "h": 19.5,
    "name": null
  },
  {
    "cx": 96.6,
    "cz": -341.1,
    "w": 28.3,
    "d": 28.7,
    "h": 10.7,
    "name": null
  },
  {
    "cx": 233.9,
    "cz": -314.7,
    "w": 24.6,
    "d": 29.8,
    "h": 49.1,
    "name": null
  },
  {
    "cx": 24.6,
    "cz": -70.6,
    "w": 23.8,
    "d": 31.4,
    "h": 39.5,
    "name": "Cambria Hotel"
  },
  {
    "cx": 271.3,
    "cz": -242.4,
    "w": 23.4,
    "d": 31.4,
    "h": 18.6,
    "name": "Harold and Miriam Steinberg Center for Theatre"
  },
  {
    "cx": 120.3,
    "cz": -168.9,
    "w": 27.6,
    "d": 22.5,
    "h": 16.9,
    "name": null
  },
  {
    "cx": 116.8,
    "cz": -395.7,
    "w": 24.2,
    "d": 34.1,
    "h": 34.1,
    "name": null
  }
];
