# Review notes (App Store Connect › App Review Information, and Play Console › App content › App access)

Fill in the code once REVIEW_OTP is set on the live server (see server/scripts/seed-review.ts).

---

era92 Carwash lets customers book and pay for a car wash at a branch in Uganda. Sign-in is by phone number and a one-time SMS code. Because our SMS only reaches Ugandan networks, the numbers below accept a fixed code instead and no SMS is sent.

Sign in: tap "Continue with phone number", enter the number (the +256 prefix is already filled in), then enter the code.

Customer: 0700900001
Worker:   0700900002
Manager:  0700900003
Owner:    0700900004
Code for every number: ____
All four numbers belong to a demo business ("92 CarWash Demo", branch code REV), so nothing you do reaches real customers or staff.

CUSTOMER FLOW
1. Sign in as the customer.
2. Tap "Scan" (or any service tile). On the scan screen tap "Enter branch code", type REV and confirm. (Or tap the branch name at the top of the home screen to pick from the list.)
3. Choose a vehicle and service and confirm the booking. The home screen shows the tracker, with "Cancel booking" under it.
4. Payment happens after the wash, by mobile money (Flutterwave) or cash at the bay. It is for a physical service, so in-app purchase does not apply (Guideline 3.1.3(e)).

WORKER / MANAGER FLOW (optional)
5. Leave the customer booking open. Sign out (Menu › Profile › Log out) and sign in as the worker. Switch "On duty" on: the booking is offered to the worker, who can accept it and finish it with the slide.
6. The manager and owner numbers show the branch dashboard, cash handovers and reports. Staff accounts are created by the business; nobody can sign up as staff.

ACCOUNT DELETION
Menu › Profile › Delete account (customers). Web: https://carwash.villacode.site/delete-account.html

LINKS
Privacy: https://carwash.villacode.site/privacy.html
Terms:   https://carwash.villacode.site/terms.html
Support: https://carwash.villacode.site/support.html

Camera is used only to scan the branch QR code; location only to list nearby branches. Both are optional — the branch code can be typed instead.
