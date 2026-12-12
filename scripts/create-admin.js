// Usage: npm run create-admin -- "Admin Name" admin@example.com StrongPassword123
require('dotenv').config();
const bcrypt = require('bcrypt');
const User = require('../models/User');
const db = require('../config/db');

(async () => {
  const [name, email, password] = process.argv.slice(2);
  if (!name || !email || !password) {
    console.log('Usage: npm run create-admin -- "Name" email password');
    process.exit(1);
  }
  if (await User.findByEmail(email.toLowerCase())) {
    console.log('That email already exists');
    process.exit(1);
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({ name, email: email.toLowerCase(), phone: '', passwordHash, role: 'admin' });
  console.log(`Admin created: ${email}`);
  await db.end();
})().catch((e) => { console.error(e); process.exit(1); });
