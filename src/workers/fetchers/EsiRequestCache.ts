import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import type { IEsiService } from "../../services/esi/IEsiService";

export class EsiRequestCache {
  private cache = new Map<string, unknown>();
  constructor(
    private esiService: IEsiService,
    private charId: string,
    private accessToken: string,
    private grantedScopes?: ReadonlySet<string>
  ) {}

  get<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    let cached = this.cache.get(key);
    if (!cached) {
      cached = fetcher();
      this.cache.set(key, cached);
    }
    if (cached instanceof Promise) {
      return cached;
    }
    throw new Error(`Cache error: value for ${key} is not a Promise`);
  }

  private getScoped<T>(scope: string, key: string, fetcher: () => Promise<T | null>): Promise<T | null> {
    if (!hasGrantedScope(this.grantedScopes, scope)) {
      return Promise.resolve(null);
    }
    return this.get(key, fetcher);
  }

  getSkillQueue() { return this.getScoped(ESI_SCOPE.READ_SKILLQUEUE, 'skills', () => this.esiService.skills.getSkillQueue(this.charId, this.accessToken)); }
  getCharacterSkills() { return this.getScoped(ESI_SCOPE.READ_SKILLS, 'charSkills', () => this.esiService.skills.getCharacterSkills(this.charId, this.accessToken)); }
  getIndustryJobs() { return this.getScoped(ESI_SCOPE.READ_INDUSTRY_JOBS, 'industry', () => this.esiService.industry.getIndustryJobs(this.charId, this.accessToken)); }
  getPlanets() { return this.getScoped(ESI_SCOPE.MANAGE_PLANETS, 'planets', () => this.esiService.industry.getPlanets(this.charId, this.accessToken)); }
  getWallet() { return this.getScoped(ESI_SCOPE.READ_WALLET, 'wallet', () => this.esiService.wallet.getWallet(this.charId, this.accessToken)); }
  getLocation() { return this.getScoped(ESI_SCOPE.READ_LOCATION, 'location', () => this.esiService.character.getLocation(this.charId, this.accessToken)); }
  getShip() { return this.getScoped(ESI_SCOPE.READ_SHIP_TYPE, 'ship', () => this.esiService.character.getShip(this.charId, this.accessToken)); }
  getClones() { return this.getScoped(ESI_SCOPE.READ_CLONES, 'clones', () => this.esiService.character.getClones(this.charId, this.accessToken)); }
  getFatigue() { return this.getScoped(ESI_SCOPE.READ_FATIGUE, 'fatigue', () => this.esiService.character.getFatigue(this.charId, this.accessToken)); }
  getTransactions() { return this.getScoped(ESI_SCOPE.READ_WALLET, 'transactions', () => this.esiService.wallet.getTransactions(this.charId, this.accessToken)); }
  getMailLabels() { return this.getScoped(ESI_SCOPE.READ_MAIL, 'mailLabels', () => this.esiService.character.getMailLabels(this.charId, this.accessToken)); }
  getContracts() { return this.getScoped(ESI_SCOPE.READ_CONTRACTS, 'contracts', () => this.esiService.character.getContracts(this.charId, this.accessToken)); }
  getMarketOrders() { return this.getScoped(ESI_SCOPE.READ_MARKET_ORDERS, 'marketOrders', () => this.esiService.wallet.getMarketOrders(this.charId, this.accessToken)); }
  getNotifications() { return this.getScoped(ESI_SCOPE.READ_NOTIFICATIONS, 'notifications', () => this.esiService.character.getCharacterNotifications(this.charId, this.accessToken)); }
  getWalletJournal() { return this.getScoped(ESI_SCOPE.READ_WALLET, 'journal', () => this.esiService.wallet.getWalletJournal(this.charId, this.accessToken)); }
}
