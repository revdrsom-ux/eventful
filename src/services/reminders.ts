/**
 * The reminder scheduler.
 *
 * Once a minute it does two jobs:
 *  1. createCreatorReminders: for every ticket and every reminder time the creator set,
 *     make sure a reminder row exists.
 *  2. sendDueReminders: send an email for every reminder whose time has come.
 *
 * Reminders set by eventees themselves are stored by the routes in routes/reminders.ts
 * and are sent by job 2 as well.
 */
import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Reminder } from '../models/Reminder.js';
import { User } from '../models/User.js';
import { sendEmail } from './mailer.js';

// Milliseconds in one hour. JavaScript dates count in milliseconds.
const HOUR = 60 * 60 * 1000;

/**
 * Job 1: create reminder rows from the creator's reminderHours.
 * For an event on a given date with reminderHours [24, 168], each ticket holder gets
 * a reminder 24 hours before and another 168 hours (one week) before.
 */
async function createCreatorReminders(): Promise<void> {
  // Only events that have not happened yet.
  const events = await Event.find({ date: { $gt: new Date() } });

  for (const event of events) {
    const tickets = await Ticket.find({ event: event._id });

    for (const ticket of tickets) {
      // When the ticket was bought, in milliseconds.
      const boughtAt = (ticket.get('createdAt') as Date).getTime();

      for (const hours of event.reminderHours) {
        const remindAt = new Date(event.date.getTime() - hours * HOUR);

        // Skip reminder times that had already passed when the ticket was bought,
        // so nobody gets "one week to go" two days before the event.
        if (remindAt.getTime() < boughtAt) continue;

        // upsert creates the row only if it does not exist yet, so duplicates never appear.
        // $setOnInsert sets the extra fields only when the row is created.
        await Reminder.updateOne(
          { user: ticket.eventee, event: event._id, remindAt },
          { $setOnInsert: { source: 'creator', sent: false } },
          { upsert: true }
        );
      }
    }
  }
}

/**
 * Job 2: send every reminder that is due and has not been sent yet.
 */
async function sendDueReminders(): Promise<void> {
  // $lte means "less than or equal to": the reminder time is now or earlier.
  const due = await Reminder.find({ sent: false, remindAt: { $lte: new Date() } });

  for (const reminder of due) {
    // Mark it as sent in one step. If another run already took it, claimed is null
    // and we skip it, so the same reminder is never emailed twice.
    const claimed = await Reminder.findOneAndUpdate({ _id: reminder._id, sent: false }, { sent: true });
    if (!claimed) continue;

    const event = await Event.findById(reminder.event);
    const user = await User.findById(reminder.user);

    // Skip if something was deleted, or the event has already started.
    if (!event || !user || event.date.getTime() < Date.now()) continue;

    // Write the date in Nigerian style, in Lagos time.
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

/**
 * Start the scheduler. Called once when the server starts.
 */
export function startReminderScheduler(): void {
  // "running" stops two checks from overlapping if one takes longer than a minute.
  let running = false;

  // setInterval runs the function again and again; 60_000 milliseconds = 60 seconds.
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await createCreatorReminders();
      await sendDueReminders();
    } catch (error) {
      // Log the problem instead of crashing the whole server.
      console.error('Reminder check failed:', error);
    } finally {
      // Always allow the next run, even after an error.
      running = false;
    }
  }, 60_000);
}