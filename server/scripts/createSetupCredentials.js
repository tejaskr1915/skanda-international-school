#!/usr/bin/env node
/**
 * Interactive CLI to create or update System Setup Console credentials in MySQL.
 * Usage:
 *   cd server && npm run setup:credentials
 *   (or) cd server && npm run setup:super-admin
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME) {
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT || '3306';
  const user = encodeURIComponent(process.env.DB_USER);
  const pass = process.env.DB_PASSWORD !== undefined ? encodeURIComponent(process.env.DB_PASSWORD) : '';
  const dbName = process.env.DB_NAME;
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `mysql://${user}:${pass}@${host}:${port}/${dbName}`;
  }
}

const readline = require('readline');
const bcrypt = require('bcryptjs');
const prisma = require('../src/db');

function askQuestion(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function askHidden(query) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(query);

    if (!stdin.isTTY) {
      // Fallback for non-TTY stdin
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question('', (ans) => {
        rl.close();
        resolve(ans);
      });
      return;
    }

    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const onData = (ch) => {
      const char = String(ch);
      if (char === '\r' || char === '\n' || char === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        resolve(value);
      } else if (char === '\u0003') {
        stdin.setRawMode(false);
        stdout.write('\nCancelled.\n');
        process.exit(1);
      } else if (char === '\u007f' || char === '\b') {
        if (value.length > 0) {
          value = value.slice(0, -1);
          stdout.write('\b \b');
        }
      } else {
        value += char;
        stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

async function main() {
  console.log('\n==========================================================');
  console.log('  Skanda International School — System Console Credentials');
  console.log('==========================================================\n');

  try {
    if (process.argv.includes('--delete')) {
      const answer = await askQuestion('Are you sure you want to delete all System Console credentials? (y/N): ');
      if (String(answer || '').trim().toLowerCase() !== 'y' && String(answer || '').trim().toLowerCase() !== 'yes') {
        console.log('Cancelled. Existing credentials were not modified.\n');
        return;
      }
      const deleted = await prisma.systemSetupCredential.deleteMany({});
      console.log(`\n✅ Deleted ${deleted.count} System Console credential record(s) from MySQL.\n`);
      return;
    }

    const existingCount = await prisma.systemSetupCredential.count();
    if (existingCount > 0) {
      console.error('Setup credentials are already created.');
      console.error('To create new credentials, first delete the existing credentials by running:');
      console.error('  npm run setup:credentials:delete');
      console.error('Then run `npm run setup:credentials` again.\n');
      process.exit(1);
    }

    const rawUsername = await askQuestion('Setup Username (min 3 chars): ');
    const username = String(rawUsername || '').trim();
    if (username.length < 3) {
      console.error('❌ Error: Setup Username must be at least 3 characters.');
      process.exit(1);
    }

    const password = await askHidden('Setup Password (min 8 chars): ');
    if (String(password || '').length < 8) {
      console.error('❌ Error: Setup Password must be at least 8 characters.');
      process.exit(1);
    }

    const confirmPassword = await askHidden('Confirm Setup Password: ');
    if (password !== confirmPassword) {
      console.error('❌ Error: Passwords do not match.');
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.systemSetupCredential.upsert({
      where: { username },
      update: {
        passwordHash,
        isActive: true
      },
      create: {
        username,
        passwordHash,
        isActive: true
      }
    });

    console.log(`\n✅ System Setup Console credentials saved for username "${username}".`);
    console.log('   You can now unlock /setup-super-admin using these credentials.\n');
  } catch (err) {
    console.error('❌ Failed to save setup credentials:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
