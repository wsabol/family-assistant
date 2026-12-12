# Pilot notifications

Email is the planned outbound channel for the ParentSquare pilot. The dashboard also shows sync status and pending review. There is no inbound email or SMS flow.

| Notification | When it is useful |
| --- | --- |
| Digest | A summary of upcoming school events, deadlines, preparation, and important changes, with source links. |
| Reminder | A dated item still needs action, such as returning a permission slip or bringing supplies. |
| Reconnect | ParentSquare requires local sign-in or MFA. Include the last successful sync time and point the parent to the Mac. |

Let parents opt into digests and reminders. Schedule from the household time zone. Track attempts by household, item, and reminder time so retries do not send duplicates. If the Mac stops reporting, show stale data and the last successful sync instead of assuming MFA is required. MCP and chat should report stale data when answering from a delayed import.

Calendar delivery is separate and optional. See [Google Calendar setup](google-cloud-setup.md).
