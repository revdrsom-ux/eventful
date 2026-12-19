import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Reminder } from '../models/Reminder.js';
import { User } from '../models/User.js';
import { sendEmail } from './mailer.js';

const HOUR = 60 * 60 * 1000;

async function createCreatorReminders(): Promise<void> {
  const events = await Event.find({ date: { $gt: new Date() } });
  for (const event of events) {
    const tickets = await Ticket.find({ event: event._id });
    for (const ticket of tickets) {
      const boughtAt = (ticket.get('createdAt') as Date).getTime();
      for (const hours of event.reminderHours) {
        const remindAt = new Date(event.date.getTime() - hours * HOUR);
        if (remindAt.getTime() < boughtAt) continue;
        await Reminder.updateOne(
          { user: ticket.eventee, event: event._id, remindAt },
          { $setOnInsert: { source: 'creator', sent: false } },
          { upsert: true }
        );
      }
    }
  }
}

async function sendDueReminders(): Promise<void> {
  const due = await Reminder.find({ sent: false, remindAt: { $lte: new Date() } });
  for (const reminder of due) {
    const claimed = await Reminder.findOneAndUpdate({ _id: reminder._id, sent: false }, { sent: true });
    if (!claimed) continue;
    const event = await Event.findById(reminder.event);
    const user = await User.findById(reminder.user);
    if (!event || !user || event.date.getTime() < Date.now()) continue;
    const when = event.date.toLocaleString('en-NG', {
      timeZone: 'Africa/Lagos',
      dateStyle: 'full',
      timeStyle: 'short',
    });
    await sendEmail(
      user.email,
      `Reminder: ${event.title}`,
      `Hi ${user.name}, ${event.title} is coming up on ${when} at ${event.venue}. Remember to bring your QR ticket.`
    );
    console.log(`Reminder sent to ${user.email} for ${event.title}`);
  }
}

export function startReminderScheduler(): void {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await createCreatorReminders();
      await sendDueReminders();
    } catch (error) {
      console.error('Reminder check failed:', error);
    } finally {
      running = false;
    }
  }, 60_000);
}