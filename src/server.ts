import { app } from './app.js';
import { connectDB } from './config/db.js';
import { startReminderScheduler } from './services/reminders.js';

const PORT = Number(process.env.PORT) || 3000;

await connectDB();

app.listen(PORT, () => {
  console.log(`your app is running on ${PORT}`);
  startReminderScheduler();
});