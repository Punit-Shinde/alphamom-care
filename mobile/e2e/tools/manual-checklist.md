## Manual phone checklist (not run)

These need a real Android phone and a release or development build (not Expo Go, not the browser).
Use a fresh install unless a step says otherwise. Tick each box when the expected result is seen;
write the phone model and Android version next to any box that fails.

Phones: ☐ Motorola (model: ______, Android __) ☐ Samsung (model: ______, Android __)

### Alarms and dose notifications

1. ☐ Add a medicine with a reminder 3 minutes from now. Lock the phone.
   Expected: it rings at the exact minute (not a minute or two early), on the alarm channel, with sound and vibration, and shows on the lock screen.
2. ☐ From the notification, tap **Taken** without opening the app.
   Expected: the notification goes away; open the app: Today's Medicines and Home show the dose Taken, the bell list shows it read and confirmed.
3. ☐ Next dose: tap **Snooze**.
   Expected: it rings again after the snooze time set in Notification Settings (default 15 min; also try 5, 10, 30).
4. ☐ Next dose: tap **Skip**.
   Expected: the app opens on the skip sheet (note field; This dose only, Until tomorrow, Custom time), not on Home. Choose one: the dose shows Skipped.
5. ☐ Let a dose ring and do nothing.
   Expected: a second reminder about 30 minutes later; after that the dose shows Missed in Medicine History. It does not ring again after you act on it.
6. ☐ Fresh install, add a medicine.
   Expected: the app asks for "Alarms & reminders" (exact alarm) permission with its explanation. Deny it: the app still schedules the dose and says it may ring a few minutes off. Allow it in system settings: next dose is exact.
7. ☐ Turn alarm sound off in Notification Settings (silent channel).
   Expected: the dose notification vibrates with no sound. Do Not Disturb on: the alarm channel still rings; the silent one does not.
8. ☐ Schedule a dose 5 minutes out, then restart the phone.
   Expected: the dose still rings on time after the reboot without opening the app.
9. ☐ Pause a medicine, then delete another.
   Expected: neither rings at its next time. Resume the paused one: it rings again from the next dose.
10. ☐ Change the phone's time zone or date by a day and back.
    Expected: no duplicate or lost alarms.
11. ☐ Turn on Battery Saver (and on Samsung: put the app in "Sleeping apps"; on Motorola: battery optimisation on).
    Expected: doses still ring on time; note any delay in minutes.
12. ☐ Vaccine due and appointment reminders (5, 4, 3 and 0 days before).
    Expected: each arrives on its day, on the reminders channel, and opens the right page when tapped.

### Notification icon

13. ☐ Light mode: the small status-bar and notification icon is the white AlphaMom logo, not a solid square.
14. ☐ Dark mode: same check; the icon is visible and not a box.

### Alphi on-device model

15. ☐ Account > Privacy & Backup: start the model download on Wi-Fi.
    Expected: progress moves to 100% (not stuck at 96%), the checksum passes and Alphi says it is ready.
16. ☐ Pause the download at about 30%, resume.
    Expected: it continues from where it stopped; it does not start a second download.
17. ☐ Start the download, send the app to the background for 2 minutes, come back.
    Expected: progress continued or resumes on return; no corrupt file.
18. ☐ Turn on airplane mode during the download.
    Expected: a clear error and a working Resume when the network is back.
19. ☐ If a wrong-size file is ever served (or the file is replaced on disk), Expected: the app shows an error, it does not loop.
20. ☐ Ask Alphi 5 questions (cycle, medicine, child vaccine, appointment, general).
    Expected: answers in a few seconds, use the user's own data, never mix up mother and child ("I am 36 months old"), no "which medicine?" for routine questions.
21. ☐ Voice input in Alphi, My Notes and a save card: tap the mic, speak with pauses, tap again.
    Expected: the mic stays on through pauses, the words appear in the box, sending or typing stops dictation. Try in English, Hindi and Marathi.
22. ☐ Remove the model in Privacy & Backup. Expected: storage is freed and Alphi falls back to typed commands.

### Camera, gallery, haptics, gestures

23. ☐ Meds & Care > + Add > Scan prescription or bill: photograph a strip and a printed bill.
    Expected: the camera permission prompt, then the fields are filled; a badly read name shows the "please check the name" warning and is not saved without confirmation.
24. ☐ Edit profile and child profile: pick a photo from the gallery; deny gallery permission once.
    Expected: the photo shows and survives an app restart and a backup restore; denial shows a message, no crash.
25. ☐ Tap Taken, Save, Mark done and the bottom tabs.
    Expected: a short haptic tick where the app gives one; none when the phone's touch feedback is off.
26. ☐ Health Insights and the WHO growth chart: drag a finger along a chart, then scroll the page starting on the chart.
    Expected: dragging horizontally moves the readout; a vertical swipe scrolls the page and does not get stuck on the chart.
27. ☐ Android back button and the back gesture from every sub-page (Doctors, Pharmacy, My Notes, Health Vitals, Insights, each dialog).
    Expected: back closes the dialog or returns to the page it was opened from; on Home it does not drop data or log out.
28. ☐ Keyboard: open every form with text fields.
    Expected: the field being typed in stays above the keyboard; the bottom nav hides while typing.

### Screens

29. ☐ Motorola screen: walk every tab at default font size and at the largest font size.
    Expected: no text cut off or overlapping (Home cards, medicine cards, calendar, tab labels).
30. ☐ Samsung screen: same as 29, plus with the gesture bar and with the 3-button bar.
    Expected: the floating nav never covers the last card of a page.
