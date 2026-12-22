# Play Console data safety: two drafts

**Both are drafts. The owner confirms every answer in Play Console before submitting it** (ROADMAP D23). They describe the code in
this repository, not the finished Android app: the Android project, its plugins and its SDKs are not here. The live form was not open
when this was written, so if its wording differs, answer the question it asks. This is not legal advice.

| Use | When |
|---|---|
| **Draft 1: no data collected** | `P4_AN_PROVIDER` is `null` in `game.js`, and purchases and ads are the simulated ones. These are releases 2.3 and 2.4 |
| **Draft 2: with a provider** | from the first build that ships an analytics, ads or billing SDK (the soft launch) |

One real SDK is enough to end draft 1. If only billing goes live first, take draft 2 with the purchase row alone.

**Either draft needs a privacy policy (D25).** Play asks every app for this form and for the address of a privacy policy, also an app
that collects nothing. It also wants a link to the policy, or its text, inside the app. The game has neither yet; Settings → Data &
privacy is the place for it.

## Draft 1: no data collected (releases 2.3 and 2.4)

| Question | Answer |
|---|---|
| Does the app collect or share any required user data types? | No |
| Is all user data encrypted in transit? | Not applicable (no data leaves the device) |
| Can users request that data be deleted? | Not applicable; all progress is on the device (uninstalling deletes it) |
| Notes for the reviewer | Purchases and ads are simulated in this build; the transfer code and the weekly result (since 2.4) are text the player copies by hand |

"Not applicable" means there is nothing to answer: if the form does not ask the question after the first "No", leave it out.

**What this rests on.** Google counts data as collected when the app sends it off the device. `tools/bot/net.js` fails if the game makes
any request. It opens every screen, plays 12 full runs and a weekly, and it found none. The save, the run log and the analytics answer stay in the
app's own storage. *Share result* puts one line on the clipboard (week, ship, score, wave, time, kills, weapons and a callsign the player
can choose); the player sends it with another app, or not at all. The game has no chat, no list of players and no server. The consent prompt cannot show while there is no provider.

**Check these in the Android project first.** The game's code cannot settle them, and each one can make an answer above wrong:

| Check | Why | What to do |
|---|---|---|
| Android's own backup | It is on unless the app turns it off: it copies app data to the player's Google Drive and restores it after a reinstall. If that includes the game's save (install, play, back up, reinstall, look), "uninstalling deletes it" is not the whole truth | **Recommended: leave it on**, because it protects the player's progress, and say: "All progress is on the device; uninstalling deletes it there. If Android backup is on, a copy may stay in the player's own Google account." Or set `android:allowBackup="false"` and keep the short answer; some phones still copy app data directly to a new phone |
| Usage statistics of Android WebView | The WebView sends its own statistics to Google for players who share diagnostics with Google | Add `<meta-data android:name="android.webkit.WebView.MetricsOptOut" android:value="true" />` inside `<application>` to turn them off. This does not turn off WebView crash reports, which follow the same Google setting of the player |
| Plugins | Any Capacitor plugin or Gradle dependency can send data of its own | The README asks for `@capacitor/app` only (the back button). Look up the disclosure of anything else you add |

## Draft 2: with a provider (soft launch)

Finish this once D24 has picked the SDKs. **Verify every row against that SDK's own disclosure**: the SDK decides what is collected, not
this table.

| Data type | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|
| App activity: app interactions (the 4.2.2 events) | yes | no (processor only) | yes (consent prompt) | Analytics |
| App info and performance: diagnostics (`perf`) | yes | no | yes | Analytics |
| Device or other IDs (the provider's install id) | yes | no | yes | Analytics |
| Device or other IDs, approximate location, app interactions (AdMob, if rewarded ads ship) | per AdMob's disclosure | per AdMob | per UMP consent | Advertising (the revive ad only) |
| Financial info: purchase history (Play Billing / RevenueCat) | per the billing SDK's disclosure | per that SDK | no | App functionality |

| Question | Answer |
|---|---|
| Is all user data encrypted in transit? | Yes |
| Can users request that data be deleted? | Yes, through the provider's deletion request process (link in the privacy policy, D25) |

**Fill in before you submit**

- The provider's name. It must be the name in `P4_AN_PROVIDER`, because the prompt and Settings show that name to the player.
- The privacy policy's address and the deletion link (D25).
- The rows of SDKs that do not ship: delete them.

**Check before you submit**

- The prompt promises "No personal data, no ad profile". So the analytics SDK sends nothing before the player's yes, its automatic
  collection (sessions, screens, advertising ID) is off, and it is not linked to the ads SDK.
- The events are only the 4.2.2 list (`P4_EVENTS` in `game.js`). They carry no name, free text, save id or device id.
- "No thanks", an unanswered prompt and the Settings switch turned off all send nothing.
- The Android backup answer from draft 1 still holds. A restored backup can bring the player's analytics answer with it; Settings changes it.

## Sources

- Play Console Help: [Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469) (what "collect" means) and [User Data](https://support.google.com/googleplay/android-developer/answer/10144311) (the privacy policy). Both were read as search results, not on the pages themselves: check them
- [Android Developers: Auto Backup](https://developer.android.com/identity/data/autobackup)
- [Android Developers: User privacy in WebView reporting](https://developer.android.com/develop/ui/views/layout/webapps/webview-privacy)
- The answers and the draft 2 table: [phase4-breadth-and-cadence.md](phase4-breadth-and-cadence.md), 4.2.4
