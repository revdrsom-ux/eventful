/**
 * Server entry point: connects to the database, opens the port and starts the
 * reminder scheduler. The Express app itself is built in app.ts.
 * On Vercel this file is not used, because Vercel runs app.ts directly.
 */
import { app } from './app.js';
import { connectDB } from './config/db.js';
import { startReminderScheduler } from './services/reminders.js';

// Hosting services give the port in the PORT setting. Use 3000 on a local computer.
const PORT = Number(process.env.PORT) || 3000;

// Connect to the database before accepting any requests.
await connectDB();

app.listen(PORT, () => {
  console.log(`your app is running on ${PORT}`);

  // Start the once-a-minute check that sends reminder emails.
  startReminderScheduler();
});