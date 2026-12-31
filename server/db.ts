import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.ts';

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is missing. Add it to .env');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
