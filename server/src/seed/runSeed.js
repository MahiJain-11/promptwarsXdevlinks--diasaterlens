import { seedDemoDatabase } from './demoData.js';
import { db } from '../db/database.js';

async function main() {
  console.log(`Seeding DisasterLens demo database (provider: ${db.provider})...`);
  const summary = await seedDemoDatabase();
  console.log('Seed complete:', summary);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
