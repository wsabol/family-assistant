# Chaos Coordinator - Strategy

## Purpose

Lighten the cognitive load of modern parenting by providing structure to the chaos of emails and notifications parents receive.

Parents should be able to complete onboarding and trust the assistant to handle routine actions. They should not have to learn a new system or continually supervise it to receive value.

## Initial audience

The initial audience is a small group of families, expanding from use in the founder's own household.

V1 supports one parent per family, with a single SMS conversation and family memory for that parent. Multiple-caregiver support is deferred beyond V1.

Design for nontechnical moms and busy parents: people whose time and attention are already stretched, and who need help remembering and acting on family information. Technical setup and ongoing administration should not become another parental responsibility.

## Product promise

An assistant that remembers the things parents constantly need to keep track of and handles routine actions through the tools they already use.

Companion app available, but not required. SMS is the everyday interface. The experience should feel like interacting with a human, not an app. It should "just work" out of the box.

## Experience

### Onboard once, then provide ongoing help

Onboarding is available in-app or can begin by texting the service number. A text from a new number initiates account onboarding. SMS onboarding collects family context conversationally and includes a link to complete Google OAuth. Both paths establish the information, connections, preferences, and permissions needed for automatic handling.

Onboarding must cover:

- **Children:** each child's name, grade, birthday, and schools.
- **Weather location:** ZIP code for the weather forecast in the evening digest.
- **Google connections:** Gmail and Calendar OAuth permissions.
- **Tracking scope:** school, extracurriculars, or both.
- **Information sources:** which platforms send the family's updates, such as ParentSquare for school or Band for theater. Families can identify these during onboarding or refine them as they go; a complete inventory is not required up front.

Identifying a platform does not imply a direct integration. V1 monitors email; how to monitor sources beyond email is deferred.

Onboarding should explain what the assistant can do, what it will do automatically, and when it will contact the parent, using plain language.

### Let the parent dictate the experience

The assistant can be a quiet email-to-calendar pipeline or a more interactive assistant. Both are valid ways to use the product. Conversation is available when useful; regular engagement should not be required to keep routine work moving.

The account profile includes in-app toggles to enable or disable automated communications. Users can also ask in natural language over SMS to change their settings.

### Use SMS as the harness

Parents interact with the assistant through text messages rather than a required companion app. Requests, clarifications, and responses should fit naturally into an SMS conversation.

The optional app supports onboarding, account settings, and full memory review, but everyday value must not depend on opening a dashboard or checking an in-app review queue.

### Remember family context

The intended model is an assistant with persistent internal memory tailored to parenting, similar in spirit to a dedicated OpenClaw instance. This describes the experience, not a commitment to a particular implementation.

Memory should help the assistant interpret incoming information in the family's context and avoid repeatedly asking for information the parent has already supplied. It includes:

- **Foundational facts:** family members, names, ages, birthdays, schools, and other basic family context.
- **Activities and source mappings:** each family member's school, grade, and activities, mapped to current message threads, senders, and domains. For example, Susie's soccer and school updates must be distinguished from John's basketball, piano, and middle-school updates. These mappings are critical to triaging incoming information correctly.
- **Interests and preferences:** likes and dislikes learned as the parent shares them. For example, “John does not like chess, take this off my calendar” provides context for future event triage and potentially gift ideas. Preferences evolve over time.
- **Family insights:** an editable overview of the assistant's understanding of the family's operational style, activity level, and personality. These assessments should be distinguishable from facts explicitly supplied by the parent.

Parents can ask what the assistant remembers and request corrections through SMS. They can read and review the full memory in-app. How parents delete remembered information remains an open decision.

Internally, memory can be stored as Markdown, similar to OpenClaw's MEMORY.md or SOUL.md; the storage implementation is not fixed by this strategy.

## Starting workflow and scope

The existing school-email-to-calendar pipeline is the starting workflow. It provides a concrete way to turn incoming information into useful action without requiring a parent to manually transfer details.

Initial automatic actions are:

- Monitor and process email within the family's chosen tracking scope.
- Turn relevant information into calendar events.
- Provide an evening daily digest at 6 p.m. in the user's local time zone to help the family prepare for tomorrow.
- Provide a weekly look ahead covering the next 2–4 weeks and preparation that may need to start early.

These routine actions should run after onboarding without requiring approval for every item. Not every email needs a calendar event or any action. Informational messages can be retained in memory for the weekly digest.

The evening digest includes tomorrow's schedule, preparation reminders for those events, tomorrow's weather forecast, and an invitation to review unresolved questions when there are any. Its tone should be cute and friendly where appropriate, using emojis and acknowledging birthdays and holidays such as Halloween.

The weekly look ahead arrives Monday at 9 a.m. in the user's local time zone and helps parents prepare 2–4 weeks ahead, such as ordering birthday presents or shopping for an upcoming trip.

V1 includes preparation reminders within digests. Standalone reminders remain deferred beyond V1. The intended future standalone reminder channels are SMS and Google Calendar notifications.

### Resolve ambiguity without overwhelming the parent

Include routine ambiguities in the daily digest as a short invitation to review, rather than a list of questions that all need answers at once. For example: “I added 4 events. Two details need your input—reply REVIEW whenever you have a moment.”

When the parent responds, ask one question at a time, starting with the most time-sensitive item. Include enough context for a short, clear answer. Resolve that question, then offer the next one.

Unclear child assignment and uncertainty about whether information calls for an event or a reminder are reasons to ask the parent for clarification. The assistant must also consider whether any action is needed at all; retaining information in memory may be sufficient. Whether these categories always warrant immediate contact, or only when waiting could cause a missed deadline or event, remains to be confirmed.

The assistant must remember which question is pending and which event or action it concerns. If a reply could refer to multiple items, clarify before making a change.

The broader purpose is organizing the information parents receive, rather than limiting the product's identity to calendar extraction. Additional notification sources and action types should be chosen with the initial families; this strategy does not yet commit to specific integrations.

Near-term work should make the existing workflow useful for a small group of nontechnical families, including onboarding, routine automation, SMS interaction, and family-specific memory.

## Design principles

- **Reduce cognitive load.** Handle routine work and make remaining decisions easy to understand. Avoid creating another inbox for parents to manage.
- **Work without a companion app.** Keep everyday interactions native and natural in SMS and outcomes in the tools parents already use.
- **Respect attention.** Support quiet operation. Contact the parent when their input is useful or required, in keeping with their preferences. Avoid "driving engagement".
- **Adapt to the family.** Use remembered context and user preferences to shape the experience.
- **Make automation trustworthy.** Preserve the existing emphasis on reliability, transparency, and reversibility. Make completed actions traceable and mistakes correctable.
- **Surface meaningful uncertainty.** Ask a clear question when information is missing or a decision exceeds the assistant's authority. Avoid inventing details to keep automation moving.
- **Use ordinary language.** Explain outcomes and choices without exposing technical machinery.

## Product decision filter

Before adding a feature, ask:

1. Does it reduce something a parent must remember, interpret, or do?
2. Can a nontechnical parent benefit without ongoing setup or supervision?
3. Does it work within the promise of no required companion app?
4. Does it respect the user's desired level of interaction and authority?
5. Can the family understand and correct the outcome if something goes wrong?

Features that add parental administration without a clear reduction in mental load need a stronger justification.

## Learning from the initial families

Expansion begins with a small group of families. Their experience should establish whether the product delivers its promise beyond the founder's household.

Proposed evaluation questions, with measures and targets still to be agreed:

- Can a nontechnical parent complete onboarding with little assistance?
- Are routine actions handled correctly without repeated intervention?
- Do parents report fewer things they need to keep track of themselves?
- Can families use the product successfully at their preferred level of interaction?
- Are clarifications and notifications useful, or do they add noise?
- When errors occur, can parents understand and correct them easily?

## Relationship to existing plans

This document records product intent and should guide design and prioritization. [The MVP plan](mvp.md) records the original implementation scope; some of its local-only, manual-review, and interface assumptions predate this direction. [The README](../README.md) describes the current implementation.

The SMS experience, onboarding, and parenting-focused memory described here are intended product direction, not claims that those capabilities are already implemented.

## Open decisions

- Should unclear child assignment or event-versus-reminder classification always trigger contact outside the digest, or only when time-sensitive?
- How do parents delete remembered information?
- Which incoming sources beyond the existing email workflow should be supported first?
- What support model and success criteria should govern the initial expansion?
