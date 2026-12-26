export interface PiSdeEntry {
  group_id: number;
  capacity?: number;
  volume?: number;
}

export const PI_SDE_DATA: Record<number, PiSdeEntry> = {
  // P2 - Enriched Uranium (group 1034, 0.75 m3)
  "44": { "group_id": 1034, "volume": 0.75 },

  // P0 Raw Planetary Resources (0.005 m3)
  "2073": { "group_id": 1035, "volume": 0.005 }, // Micro Organisms
  "2267": { "group_id": 1032, "volume": 0.005 }, // Base Metals
  "2268": { "group_id": 1033, "volume": 0.005 }, // Aqueous Liquids
  "2270": { "group_id": 1032, "volume": 0.005 }, // Noble Metals
  "2272": { "group_id": 1032, "volume": 0.005 }, // Heavy Metals
  "2286": { "group_id": 1035, "volume": 0.005 }, // Planktic Colonies
  "2287": { "group_id": 1035, "volume": 0.005 }, // Complex Organisms
  "2288": { "group_id": 1035, "volume": 0.005 }, // Carbon Compounds
  "2305": { "group_id": 1035, "volume": 0.005 }, // Autotrophs
  "2306": { "group_id": 1032, "volume": 0.005 }, // Non-CS Crystals
  "2307": { "group_id": 1032, "volume": 0.005 }, // Felsic Magma
  "2308": { "group_id": 1033, "volume": 0.005 }, // Suspended Plasma
  "2309": { "group_id": 1033, "volume": 0.005 }, // Ionic Solutions
  "2310": { "group_id": 1033, "volume": 0.005 }, // Noble Gas
  "2311": { "group_id": 1033, "volume": 0.005 }, // Reactive Gas

  // 8 Command Centers (group 1043, 500 m3)
  "2254": { "group_id": 1043, "capacity": 500 }, // Temperate Command Center
  "2524": { "group_id": 1043, "capacity": 500 }, // Barren Command Center
  "2525": { "group_id": 1043, "capacity": 500 }, // Oceanic Command Center
  "2533": { "group_id": 1043, "capacity": 500 }, // Ice Command Center
  "2534": { "group_id": 1043, "capacity": 500 }, // Gas Command Center
  "2549": { "group_id": 1043, "capacity": 500 }, // Lava Command Center
  "2550": { "group_id": 1043, "capacity": 500 }, // Storm Command Center
  "2551": { "group_id": 1043, "capacity": 500 }, // Plasma Command Center

  // 8 Launchpads / Spaceports (group 1048, 10,000 m3)
  "2256": { "group_id": 1048, "capacity": 10000 }, // Temperate Launchpad
  "2542": { "group_id": 1048, "capacity": 10000 }, // Gas Launchpad
  "2543": { "group_id": 1048, "capacity": 10000 }, // Ice Launchpad
  "2544": { "group_id": 1048, "capacity": 10000 }, // Barren Launchpad
  "2552": { "group_id": 1048, "capacity": 10000 }, // Oceanic Launchpad
  "2555": { "group_id": 1048, "capacity": 10000 }, // Lava Launchpad
  "2556": { "group_id": 1048, "capacity": 10000 }, // Storm Launchpad
  "2557": { "group_id": 1048, "capacity": 10000 }, // Plasma Launchpad

  // 8 Storage Facilities (group 1064, 12,000 m3)
  "2257": { "group_id": 1064, "capacity": 12000 }, // Ice Storage Facility
  "2535": { "group_id": 1064, "capacity": 12000 }, // Oceanic Storage Facility
  "2536": { "group_id": 1064, "capacity": 12000 }, // Gas Storage Facility
  "2541": { "group_id": 1064, "capacity": 12000 }, // Barren Storage Facility
  "2558": { "group_id": 1064, "capacity": 12000 }, // Lava Storage Facility
  "2560": { "group_id": 1064, "capacity": 12000 }, // Plasma Storage Facility
  "2561": { "group_id": 1064, "capacity": 12000 }, // Storm Storage Facility
  "2562": { "group_id": 1064, "capacity": 12000 }, // Temperate Storage Facility

  // 8 Extractor Control Units (group 1063)
  "2848": { "group_id": 1063, "capacity": 0 }, // Barren ECU
  "3060": { "group_id": 1063, "capacity": 0 }, // Gas ECU
  "3061": { "group_id": 1063, "capacity": 0 }, // Ice ECU
  "3062": { "group_id": 1063, "capacity": 0 }, // Lava ECU
  "3063": { "group_id": 1063, "capacity": 0 }, // Oceanic ECU
  "3064": { "group_id": 1063, "capacity": 0 }, // Plasma ECU
  "3067": { "group_id": 1063, "capacity": 0 }, // Storm ECU
  "3068": { "group_id": 1063, "capacity": 0 }, // Temperate ECU

  // P1 Basic Commodities (group 1042, 0.19 m3)
  "2389": { "group_id": 1042, "volume": 0.19 },
  "2390": { "group_id": 1042, "volume": 0.19 },
  "2392": { "group_id": 1042, "volume": 0.19 },
  "2393": { "group_id": 1042, "volume": 0.19 },
  "2395": { "group_id": 1042, "volume": 0.19 },
  "2396": { "group_id": 1042, "volume": 0.19 },
  "2397": { "group_id": 1042, "volume": 0.19 },
  "2398": { "group_id": 1042, "volume": 0.19 },
  "2399": { "group_id": 1042, "volume": 0.19 },
  "2400": { "group_id": 1042, "volume": 0.19 },
  "2401": { "group_id": 1042, "volume": 0.19 },
  "3645": { "group_id": 1042, "volume": 0.19 },
  "3683": { "group_id": 1042, "volume": 0.19 },
  "3779": { "group_id": 1042, "volume": 0.19 },
  "9828": { "group_id": 1042, "volume": 0.19 },

  // P2 Refined Commodities (group 1034, 0.75 m3)
  "2312": { "group_id": 1034, "volume": 0.75 },
  "2317": { "group_id": 1034, "volume": 0.75 },
  "2319": { "group_id": 1034, "volume": 0.75 },
  "2321": { "group_id": 1034, "volume": 0.75 },
  "2327": { "group_id": 1034, "volume": 0.75 },
  "2328": { "group_id": 1034, "volume": 0.75 },
  "2329": { "group_id": 1034, "volume": 0.75 },
  "2463": { "group_id": 1034, "volume": 0.75 },
  "3689": { "group_id": 1034, "volume": 0.75 },
  "3691": { "group_id": 1034, "volume": 0.75 },
  "3693": { "group_id": 1034, "volume": 0.75 },
  "3695": { "group_id": 1034, "volume": 0.75 },
  "3697": { "group_id": 1034, "volume": 0.75 },
  "3725": { "group_id": 1034, "volume": 0.75 },
  "3775": { "group_id": 1034, "volume": 0.75 },
  "3828": { "group_id": 1034, "volume": 0.75 },
  "9830": { "group_id": 1034, "volume": 0.75 },
  "9832": { "group_id": 1034, "volume": 0.75 },
  "9836": { "group_id": 1034, "volume": 0.75 },
  "9838": { "group_id": 1034, "volume": 0.75 },
  "9840": { "group_id": 1034, "volume": 0.75 },
  "9842": { "group_id": 1034, "volume": 0.75 },
  "15317": { "group_id": 1034, "volume": 0.75 },

  // P3 Specialized Commodities (group 1040, 3 m3)
  "2344": { "group_id": 1040, "volume": 3 },
  "2345": { "group_id": 1040, "volume": 3 },
  "2346": { "group_id": 1040, "volume": 3 },
  "2348": { "group_id": 1040, "volume": 3 },
  "2349": { "group_id": 1040, "volume": 3 },
  "2351": { "group_id": 1040, "volume": 3 },
  "2352": { "group_id": 1040, "volume": 3 },
  "2354": { "group_id": 1040, "volume": 3 },
  "2358": { "group_id": 1040, "volume": 3 },
  "2360": { "group_id": 1040, "volume": 3 },
  "2361": { "group_id": 1040, "volume": 3 },
  "2366": { "group_id": 1040, "volume": 3 },
  "2367": { "group_id": 1040, "volume": 3 },
  "9834": { "group_id": 1040, "volume": 3 },
  "9846": { "group_id": 1040, "volume": 3 },
  "9848": { "group_id": 1040, "volume": 3 },
  "12836": { "group_id": 1040, "volume": 3 },
  "17136": { "group_id": 1040, "volume": 3 },
  "17392": { "group_id": 1040, "volume": 3 },
  "17898": { "group_id": 1040, "volume": 3 },
  "28974": { "group_id": 1040, "volume": 3 },

  // P4 Advanced Commodities (group 1041, 50 m3)
  "2867": { "group_id": 1041, "volume": 50 },
  "2868": { "group_id": 1041, "volume": 50 },
  "2869": { "group_id": 1041, "volume": 50 },
  "2870": { "group_id": 1041, "volume": 50 },
  "2871": { "group_id": 1041, "volume": 50 },
  "2872": { "group_id": 1041, "volume": 50 },
  "2875": { "group_id": 1041, "volume": 50 },
  "2876": { "group_id": 1041, "volume": 50 }
};
