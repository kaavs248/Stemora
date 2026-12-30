import "dotenv/config";

const raw = process.env.DATABASE_URL;

if (!raw) {
  console.log("DATABASE_URL missing");
  process.exit(1);
}

try {
  const url = new URL(raw);
  const decodedPassword = decodeURIComponent(url.password);

  console.log({
    protocol: url.protocol,
    usernamePresent: Boolean(url.username),
    passwordPresent: Boolean(decodedPassword),
    passwordLength: decodedPassword.length,
    hostnamePresent: Boolean(url.hostname),
    databasePresent: Boolean(url.pathname.slice(1)),
  });
} catch {
  console.log("DATABASE_URL cannot be parsed correctly");
}
