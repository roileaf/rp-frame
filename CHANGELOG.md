# Changelog

## 1.2.2

- **socketlib is no longer needed.** RP Frame now uses Foundry's own sockets, so there is one less module to install. Keep socketlib on until everyone has reloaded after updating; then you can turn it off if nothing else uses it.

## 1.2.1

- **Preview** button next to **RP Frame: scene time limit (GM warning)** in Configure Settings: shows the red border for 5 seconds so the GM can see what it looks like.

## 1.2.0

- Scene time limit for GMs: set **RP Frame: scene time limit (GM warning)** to a number of minutes, and once an RP scene runs that long the screen border pulses red on GM screens until the scene ends. Players don't see it. Off (0) by default.

## 1.1.1

- The scene request sound is now RP Frame's own bell, much louder than Foundry's notification sound it replaces. GMs who picked their own sound keep it.

## 1.1.0

- GMs hear a sound when a player asks to start an RP scene (joins the queue while no scene is running). Pick another sound, or clear it to turn the alert off, in **RP Frame: scene request sound (GM)**.

## 1.0.5

- Fix a console error ("Cannot read properties of null (reading 'refCount')") when the speaking player's token was redrawn or deleted. The speaker ring now comes back on a redrawn token.

## 1.0.4

- Fix delaying your turn (Shift+Space) when the next speaker had asked to speak urgently: you now go first in line behind them, instead of to wherever they had been waiting.

## 1.0.3

- Post scene time marks in chat: every 10 minutes of an RP scene, everyone sees "RP scene: 10 minutes", "20 minutes" and so on. Change the interval or turn it off (0) with **RP Frame: scene time marks in chat**.

## 1.0.2

- Fix a console error ("Cannot read properties of undefined (reading 'get')") when another player's voice glow message arrived while Foundry was still loading.

## 1.0.1

- Add **Hold on, don't go on yet**: players ask the table not to change the subject. They keep their place in the queue (urgent still jumps ahead), and their queue chip and badge turn blue. Toggle it from token controls or with **Z**.
- Add table polls: anyone can ask a question with preset answers (Yes / No, 1–5 and more), their own choices or free-text answers, several polls can run at once, players answer in a poll window that opens for them, and results update live. GMs don't vote; they watch the results. The asker or a GM can close or remove each poll; results can hide names.
- Add a turn timer to the speaker banner (GMs only): how long the current speaker has had the spotlight, restarting with every new speaker.

## 1.0.0

First stable release, now listed on foundryvtt.com. No changes since 0.2.1.

## 0.2.1 (prerelease)

- Turn the token glow and the camera glow on or off independently: **Token glow** and **Camera glow** under What I see each have their own checkbox (your screen only).
- The voice glow window is now resizable and scrolls vertically instead of growing taller than the screen.

## 0.2.0 (prerelease)

- Add a push-to-talk mode for voice glow (**Push-to-talk: glow only while I hold my talk key** under My mic): you glow only while you hold your talk key and your mic is above the threshold. Bind the key in **Configure Controls → RP Frame: push-to-talk**, or use Mouse 4 (Back) or Mouse 5 (Forward), which then no longer navigate the browser. Releasing the key, or leaving Foundry's window, stops the glow right away.
- Add optional voice glow: while the GM enables it, talking players' character tokens and camera tiles glow green. Each browser measures only its own mic level locally; only talking / not talking is shared, never audio. Includes player consent, opt-out, a per-client show toggle, a sensitivity meter, a per-client glow appearance window (color, size, brightness, opacity), and a GM-only muted-mic mark.
- Put all voice glow settings in one **RP Frame: voice glow** window (Table, My mic, What I see) instead of separate settings and windows. The mic meter now runs only while you press **Test mic**.
- Give the token glow and the camera glow separate appearance settings (**Token glow** and **Camera glow** under What I see), each with its own preview and reset. An existing single appearance is used for both.

## 0.1.0 (prerelease)

First public prerelease.

- Introduce RP Frame as a standalone module with optional StoryFrame integration.
- Add player scene requests, GM approval, speaking queues, urgent requests, turn delay, and GM queue management.
- Preserve editable H/X/Space/Shift+Space RP shortcuts.
- Persist scenes through refresh and show Waiting for GM inside the current speaker banner while its socket is unavailable.
- Add draggable/resizable speaker banners and player/camera queue badges.
- Highlight the current speaker's camera and tokens in green.
- Add camera portrait framing for players without video.
- Follow existing StoryFrame character spotlights and restore the prior spotlight when RP ends.
