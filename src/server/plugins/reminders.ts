// Nitro runtime plugin: starts the daily reminders when the server boots.
import { startReminderScheduler } from "../scheduler";

export default function reminders() {
  startReminderScheduler();
}
