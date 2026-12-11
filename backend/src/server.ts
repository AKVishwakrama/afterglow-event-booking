import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createApp } from "./app";

const prisma = new PrismaClient();
const port = Number(process.env.PORT || 3001);
const app = createApp(prisma);

const server = app.listen(port, () => {
  console.log(`Event Ticket Booking API listening on port ${port}`);
});

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
