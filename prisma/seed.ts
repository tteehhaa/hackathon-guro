import "dotenv/config";
import { getPrisma } from "../src/lib/prisma";

const prisma = getPrisma();

async function main() {
  await prisma.user.upsert({
    where: { email: "demo@hackathon.dev" },
    update: {},
    create: {
      email: "demo@hackathon.dev",
      name: "Demo User",
      posts: {
        create: [
          { title: "Hello, hackathon!", content: "First post", published: true },
        ],
      },
    },
  });
  console.log("Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
