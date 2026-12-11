import bcrypt from 'bcryptjs'
import { PrismaClient, UserRole } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const adminPassword = await bcrypt.hash('Admin@123456', 12)
  const userPassword = await bcrypt.hash('User@123456', 12)

  await prisma.user.upsert({
    where: { email: 'admin@afterglow.local' },
    update: { role: UserRole.ADMIN, passwordHash: adminPassword },
    create: { name: 'Afterglow Admin', email: 'admin@afterglow.local', passwordHash: adminPassword, role: UserRole.ADMIN },
  })

  await prisma.user.upsert({
    where: { email: 'guest@afterglow.local' },
    update: { passwordHash: userPassword },
    create: { name: 'Guest Explorer', email: 'guest@afterglow.local', passwordHash: userPassword, role: UserRole.USER },
  })

  const daysFromNow = (days: number, hour: number) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    date.setHours(hour, 0, 0, 0)
    return date
  }

  const events = [
    { eventCode: 'AGL-NEON-001', name: 'Neon Sky Festival', venue: 'Horizon Arena', category: 'concert', description: 'One electric night beneath the open sky.', date: daysFromNow(18, 19), price: 2499, availableSeats: 180 },
    { eventCode: 'AGL-DESIGN-002', name: 'Designing Tomorrow', venue: 'The Foundry', category: 'conference', description: 'A gathering of ideas, makers and future-facing teams.', date: daysFromNow(25, 10), price: 1299, availableSeats: 240 },
    { eventCode: 'AGL-RUN-003', name: 'City Lights Run', venue: 'Central Promenade', category: 'sports', description: 'Run beneath the city lights and finish together.', date: daysFromNow(32, 6), price: 899, availableSeats: 320 },
    { eventCode: 'AGL-JANE-004', name: 'Jane Eyre: The Play', venue: 'Grand Theatre', category: 'theatre', description: 'A bold modern staging of a timeless story.', date: daysFromNow(40, 20), price: 1699, availableSeats: 96 },
  ]

  for (const event of events) {
    await prisma.event.upsert({
      where: { eventCode: event.eventCode },
      update: event,
      create: event,
    })
  }

  console.log('Seeded 2 demo users and 4 upcoming events.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
