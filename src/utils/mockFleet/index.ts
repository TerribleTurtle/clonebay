import { MockCharacter } from './types';
import {
  activeFatigue,
  createMockShip,
  defaultClones,
  defaultContracts,
  defaultFatigue,
  defaultMarketOrders,
  defaultTransactions,
  emptyNotifications,
  nominalMail,
  warAlertNotifications,
} from './defaults';
import {
  getGreenCharSkills,
  getGreenIndustry,
  getGreenLayouts,
  getGreenPlanets,
  getGreenSkills,
  getRedIndustryCharSkills,
  getRedLayouts,
  getRedSkills,
  getYellowIndustry,
  getYellowLayouts,
} from './states';

export type { MockCharacter };

export const mockFleet: MockCharacter[] = [
  {
    characterId: '90000001',
    characterName: 'Vex Industrial',
    isk: 1450000000,
    totalSp: 48200000,
    location: { solar_system_id: 30000142 }, // Jita
    ship: createMockShip({ shipName: 'Epithal', shipTypeId: 657, itemId: 1000000016991 }),
    get skills() {
      return getGreenSkills();
    },
    get charSkills() {
      return getRedIndustryCharSkills(this.totalSp);
    },
    get industry() {
      return getGreenIndustry(); // 1 active job of 6 slots => Red empty slots
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getRedLayouts(); // Expired PI extractor => Red
    },
    clones: defaultClones,
    fatigue: defaultFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: emptyNotifications,
  },
  {
    characterId: '90000002',
    characterName: 'Kestrel Scout',
    isk: 18000000, // 18M ISK => Red wallet
    totalSp: 14800000,
    location: { solar_system_id: 31000005 }, // Thera
    ship: createMockShip({ shipName: 'Astero', shipTypeId: 33468, itemId: 1000000016992 }),
    get skills() {
      return getRedSkills(); // Empty skill queue => Red
    },
    get charSkills() {
      return getGreenCharSkills(this.totalSp);
    },
    get industry() {
      return getGreenIndustry();
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getGreenLayouts();
    },
    clones: defaultClones,
    fatigue: activeFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: warAlertNotifications,
  },
  {
    characterId: '90000003',
    characterName: 'Sora Hauler',
    isk: 2300000000,
    totalSp: 62400000,
    location: { solar_system_id: 30002187 }, // Amarr
    ship: createMockShip({ shipName: 'Bustard', shipTypeId: 12729, itemId: 1000000016993 }),
    get skills() {
      return getGreenSkills();
    },
    get charSkills() {
      return getGreenCharSkills(this.totalSp);
    },
    get industry() {
      return getGreenIndustry();
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getYellowLayouts(); // PI extractor expiring in ~4h => Yellow
    },
    clones: defaultClones,
    fatigue: defaultFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: emptyNotifications,
  },
  {
    characterId: '90000004',
    characterName: 'Nyx Researcher',
    isk: 950000000,
    totalSp: 89100000,
    location: { solar_system_id: 30000144 }, // Perimeter
    ship: createMockShip({ shipName: 'Tengu', shipTypeId: 29984, itemId: 1000000016994 }),
    get skills() {
      return getGreenSkills();
    },
    get charSkills() {
      return getGreenCharSkills(this.totalSp);
    },
    get industry() {
      return getYellowIndustry(); // Industry job finishing in ~2h => Yellow
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getGreenLayouts();
    },
    clones: defaultClones,
    fatigue: defaultFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: emptyNotifications,
  },
  {
    characterId: '90000005',
    characterName: 'Omega Prime',
    isk: 4800000000,
    totalSp: 112500000,
    location: { solar_system_id: 30002659 }, // Dodixie
    ship: createMockShip({ shipName: 'Hulk', shipTypeId: 22544, itemId: 1000000016995 }),
    get skills() {
      return getGreenSkills();
    },
    get charSkills() {
      return getGreenCharSkills(this.totalSp);
    },
    get industry() {
      return getGreenIndustry();
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getGreenLayouts();
    },
    clones: defaultClones,
    fatigue: defaultFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: emptyNotifications,
  },
  {
    characterId: '90000006',
    characterName: 'Hek Logistics',
    isk: 1850000000,
    totalSp: 37600000,
    location: { solar_system_id: 30002053 }, // Hek
    ship: createMockShip({ shipName: 'Prowler', shipTypeId: 12733, itemId: 1000000016996 }),
    get skills() {
      return getGreenSkills();
    },
    get charSkills() {
      return getGreenCharSkills(this.totalSp);
    },
    get industry() {
      return getGreenIndustry();
    },
    get planets() {
      return getGreenPlanets();
    },
    get planetLayouts() {
      return getGreenLayouts();
    },
    clones: defaultClones,
    fatigue: defaultFatigue,
    transactions: defaultTransactions,
    mail: nominalMail,
    contracts: defaultContracts,
    marketOrders: defaultMarketOrders,
    notifications: emptyNotifications,
  },
];
