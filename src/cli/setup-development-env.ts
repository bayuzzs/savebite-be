import { appendFile, chmod, lstat, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { parse } from "dotenv";

async function setup() {
  const path = new URL("../../.env", import.meta.url);
  const example = new URL("../../.env.example", import.meta.url);
  let content: string;
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(".env harus file biasa.");
    content = await readFile(path, "utf8");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    content = await readFile(example, "utf8");
    if (parse(content).NODE_ENV === "production" || process.env.NODE_ENV === "production") throw new Error("Helper hanya untuk development.");
    await writeFile(path, content, { flag: "wx", mode: 0o600 });
  }
  if (parse(content).NODE_ENV === "production" || process.env.NODE_ENV === "production") throw new Error("Helper hanya untuk development.");
  await chmod(path, 0o600);
  if (!Object.hasOwn(parse(content), "PICKUP_ENCRYPTION_KEY")) {
    await appendFile(path, `\nPICKUP_ENCRYPTION_KEY=${randomBytes(32).toString("hex")}\n`);
    console.log("Kunci development ditambahkan ke .env ignored (mode 0600), tanpa mencetak nilai.");
  } else {
    console.log("PICKUP_ENCRYPTION_KEY sudah ada; tidak ditimpa. .env mode 0600.");
  }
}
setup().catch(() => { console.error("Setup .env development gagal. Periksa file biasa dan NODE_ENV lokal."); process.exitCode = 1; });
