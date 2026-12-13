// Usage: node scripts/test-sms.js +8801700000000 "Test LexGuard alert"
require('dotenv').config();
const smsService = require('../services/smsService');
const notificationService = require('../services/notificationService');

(async () => {
  const phone = process.argv[2] || '+8801700000000';
  const message = process.argv[3] || 'LexGuard test compliance notification';

  const smsResult = await smsService.sendSms(phone, message);
  console.log('smsService.sendSms result:', smsResult);

  const notifyResult = await notificationService.notify(
    { name: 'Test User', email: 'test@example.com', phone },
    { subject: 'LexGuard Service Test', message, channels: ['email', 'sms'] }
  );
  console.log('notificationService.notify result:', notifyResult);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
