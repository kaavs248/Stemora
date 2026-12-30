import "dotenv/config";
import { Client } from "pg";

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing");
  }

  const client = new Client({ connectionString });

  try {
    await client.connect();
    const result = await client.query(
      "SELECT current_database() AS database, current_user AS username, NOW() AS server_time"
    );
    console.log("PostgreSQL connection successful:");
    console.log(result.rows[0]);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error("PostgreSQL connection failed:", error.message);
  process.exitCode = 1;
});
