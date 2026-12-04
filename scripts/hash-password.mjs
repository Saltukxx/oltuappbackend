#!/usr/bin/env node
// Prints a bcrypt hash for ADMIN_PASSWORD_HASH. The password is read from stdin
// (not argv, so it does not land in shell history):  npm run hash-password
import bcrypt from 'bcryptjs';
import readline from 'readline';

const rl = readline.createInterface({ input: process.stdin, output: process.stderr, terminal: false });
process.stderr.write('Admin password (min 12 chars), then Enter: ');
rl.once('line', async (line) => {
    rl.close();
    const password = line.trim();
    if (password.length < 12) {
        console.error('\nPassword must be at least 12 characters.');
        process.exit(1);
    }
    console.log(await bcrypt.hash(password, 12));
});
