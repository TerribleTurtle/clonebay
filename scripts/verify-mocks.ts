import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { 
  EsiSkillQueueSchema, 
  EsiIndustryJobSchema, 
  EsiPlanetSchema,
  EsiCharacterSkillsResponseSchema,
  EsiClonesSchema,
  EsiFatigueSchema,
  EsiTransactionSchema,
  EsiShipSchema,
  EsiMailLabelsSchema,
  EsiContractSchema,
  EsiPlanetLayoutSchema,
  EsiSdeTypeSchema,
  EsiSdeSystemSchema,
  EsiSdePlanetSchema,
  EsiNotificationSchema,
  EsiWalletJournalEntrySchema,
  EsiAttributesSchema,
  EsiMailHeaderSchema,
  EsiMarketOrderSchema,
  EsiLocationSchema,
  EsiWalletSchema,
  EsiResolvedNameSchema,
  EsiWarSchema
} from '../src/schemas/esi';
import {
  EsiCharacterRolesSchema,
  EsiPublicCharacterSchema,
} from '../src/schemas/esi/character';
import { EsiCorporationStructureSchema } from '../src/schemas/esi/corporation';
import {
  EveSsoTokenResponseSchema,
  EveSsoJwtPayloadSchema,
} from '../src/schemas/auth';

async function verifyMock(filename: string, schema: z.ZodTypeAny) {
  const filePath = path.join(process.cwd(), 'tests', 'fixtures', filename);
  try {
    const rawData = await fs.readFile(filePath, 'utf-8');
    const jsonData = JSON.parse(rawData);
    
    // Parse using Zod to ensure 100% strict adherence
    schema.parse(jsonData);
    console.log(`\x1b[32m[PASS]\x1b[0m ${filename} strictly matches schema.`);
  } catch (error) {
    console.error(`\x1b[31m[FAIL]\x1b[0m ${filename} failed validation!`);
    console.error(error);
    process.exit(1);
  }
}

async function main() {
  console.log('--- STRICT MOCK DATA VERIFICATION ---');
  
  await verifyMock('mockIndustryJobs.json', z.array(EsiIndustryJobSchema));
  await verifyMock('mockSkillQueue.json', z.array(EsiSkillQueueSchema));
  await verifyMock('mockPlanets.json', z.array(EsiPlanetSchema));
  
  await verifyMock('character_skills.json', EsiCharacterSkillsResponseSchema);
  await verifyMock('character_clones.json', EsiClonesSchema);
  await verifyMock('character_fatigue.json', EsiFatigueSchema);
  await verifyMock('character_transactions.json', z.array(EsiTransactionSchema));
  await verifyMock('character_ship.json', EsiShipSchema);
  await verifyMock('character_mail_labels.json', EsiMailLabelsSchema);
  await verifyMock('character_contracts.json', z.array(EsiContractSchema));
  await verifyMock('character_planet.json', EsiPlanetLayoutSchema);
  await verifyMock('universe_type.json', EsiSdeTypeSchema);
  await verifyMock('mockNotifications.json', z.array(EsiNotificationSchema));
  await verifyMock('mockWalletJournal.json', z.array(EsiWalletJournalEntrySchema));
  await verifyMock('character_public.json', EsiPublicCharacterSchema);
  await verifyMock('character_roles.json', EsiCharacterRolesSchema);
  await verifyMock('mockCorporationStructures.json', z.array(EsiCorporationStructureSchema));
  await verifyMock('mockOauth.json', EveSsoTokenResponseSchema);
  await verifyMock('pi_layout.json', EsiPlanetLayoutSchema);
  await verifyMock('mockSde.json', z.array(EsiSdeTypeSchema));
  await verifyMock('character_attributes.json', EsiAttributesSchema);
  await verifyMock('character_mail.json', z.array(EsiMailHeaderSchema));
  await verifyMock('character_market_orders.json', z.array(EsiMarketOrderSchema));
  await verifyMock('character_location.json', EsiLocationSchema);
  await verifyMock('character_wallet.json', EsiWalletSchema);
  await verifyMock('sde_system.json', EsiSdeSystemSchema);
  await verifyMock('sde_planet.json', EsiSdePlanetSchema);
  await verifyMock('universe_names.json', z.array(EsiResolvedNameSchema));
  await verifyMock('war.json', EsiWarSchema);

  const oauthRaw = await fs.readFile(path.join(process.cwd(), 'tests', 'fixtures', 'mockOauth.json'), 'utf-8');
  const oauthParsed = EveSsoTokenResponseSchema.parse(JSON.parse(oauthRaw));
  const jwtPayloadSegment = oauthParsed.access_token.split('.')[1];
  if (!jwtPayloadSegment) {
    throw new Error('mockOauth.json access_token is missing JWT payload segment');
  }
  const jwtJson = Buffer.from(jwtPayloadSegment, 'base64url').toString('utf-8');
  EveSsoJwtPayloadSchema.parse(JSON.parse(jwtJson));
  console.log('\x1b[32m[PASS]\x1b[0m mockOauth.json JWT payload strictly matches schema.');
  
  console.log('\nAll mock data is 100% compliant with Zod schemas!');
}

main().catch((err) => {
  console.error('Unhandled Verification Error:', err);
  process.exit(1);
});
