[![Latest Version](https://img.shields.io/github/v/release/roi007leaf/rp-frame?display_name=tag&sort=semver&label=Latest%20Version)](https://github.com/roi007leaf/rp-frame/releases/latest)

[![GitHub all releases](https://img.shields.io/github/downloads/roi007leaf/rp-frame/total)](https://github.com/roi007leaf/rp-frame/releases)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Frp-frame)](https://forge-vtt.com/bazaar)

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/roileaf)
[![Patreon](https://c5.patreon.com/external/logo/become_a_patron_button.png)](https://www.patreon.com/roileaf)


Shared roleplay scenes with optional StoryFrame integration. Requires socketlib; Foundry VTT 13–14.

## Use

Enable **RP Frame** and **socketlib** in Manage Modules. StoryFrame is optional. Disable Raise My Hand's RP queue (or that module) to avoid overlapping controls and banners. RP Frame has its own settings and socket namespace; it does not change either existing module.

- Players click **RP Frame — join scene** to request a scene. The GM clicks **start scene** to approve the queue and give the first participant the spotlight.
- During a scene, players join/leave, flag an urgent request, ask to **hold on** (don't change the subject yet), finish speaking, or delay their turn. Urgent moves you to the front of the queue; hold on keeps your place and turns your queue chip and badge blue so the table knows not to move on. A player is urgent or holding, not both, and either flag clears when they get the spotlight. Finishing moves the speaker to the back and advances the next participant, urgent first. Finishing as the last participant ends the scene.
- GMs use **start scene** / **end scene** in token controls. Click a queue chip to choose; right-click to remove.
- The speaker banner shows **You are speaking** or **Name speaks**. GMs also see a turn timer next to it: how long the current speaker has had the spotlight. It starts over for every new speaker and keeps no history.
- When the GM socket is unavailable, the same banner keeps its portrait and queue and reads **Waiting for GM**. No waiting banner remains after the scene ends.
- Drag the banner to move it; drag its corner to resize. Layout and visibility are per client. Queue badges appear beside player names and on cameras.
- Scenes persist through GM refresh. Offline participants are retained so a refresh does not reorder the queue. Commands wait for a ready GM socket; slow heartbeat replies have a five-second deadline.
- When a player asks to start a scene, the GM hears a bell. Each GM can pick another sound, or clear it to turn the alert off, in **RP Frame: scene request sound (GM)**. Joining a scene that is already running is quiet, and a GM refresh doesn't replay it.
- Every 10 minutes of a scene, a chat message for everyone marks the time: **RP scene: 10 minutes**, **20 minutes**, and so on. The clock starts when the GM starts the scene. Change the interval or set 0 to turn it off in **RP Frame: scene time marks in chat**. Only the GM's game posts, and a GM refresh doesn't repeat earlier marks.
- GMs can set a scene time limit in **RP Frame: scene time limit (GM warning)**. Once a scene runs that many minutes, the screen border pulses red on GM screens until the scene ends (a steady red border if the OS asks for reduced motion). Players don't see it. 0, the default, turns it off. Click **Preview** beside the setting to see the border for 5 seconds.
- Combat automatically ends RP scenes by default. Disable this in RP Frame settings if desired.

Default shortcuts, editable in Foundry's **Configure Controls**: **H** requests/leaves the queue, **X** toggles urgent speak, **Z** toggles hold on, **Space** takes/finishes spotlight (GM: approve/end scene), and **Shift+Space** delays your speaking turn. H cannot remove the active speaker; use Space to finish.

## Table polls

Anyone can ask the table a question: click **RP Frame — table poll** in token controls, press **New poll**, type the question, and pick the answers: a preset (**Yes / No**, **Yes / No / Maybe**, **Ready / Not yet**, **1–5**), your own choices (up to 8, with **Add choice**), or **Free answer** so everyone types their own. Presets fill in the choices, which you can still edit. Enter asks the question. The poll window opens for everyone with an open poll they haven't answered, including after a refresh.

- Several polls can run at once. The window lists open polls first, newest first, then closed polls as history.
- Players answer; GMs don't vote and see the live results instead. Players see a poll's results once they've answered or it's closed, and the asker sees them all along.
- You can change your answer until the poll closes. **Close poll** stops answers and **Remove** deletes the poll. Only the poll's asker or a GM can close or remove it.
- **Hide names in results** shows counts and answers without who gave them. Answers still pass through the GM's world data, so this hides names on screen; it is not a secret ballot.
- Up to 20 polls are kept; asking another drops the oldest closed one. Polls are saved in the world and need a connected GM, like scene commands.


## Voice glow

Optional, off by default. Everything lives in one window: **Configure Settings → RP Frame: voice glow → Open**. When the GM turns it on, a talking player's character tokens get a soft green glow and their camera tile a green halo. The current RP speaker keeps only the solid speaker ring.

The window has three sections, and every control saves as soon as you change it:

- **Table:** GMs get **Voice glow for this world**. Players see whether it's on instead.
- **My mic:** **Use my mic for voice glow** (turn it off to opt out at any time). **Test mic** opens a live level meter so you can set the threshold slider: raise it if background noise triggers the glow, lower it if quiet speech doesn't. The test only runs while you ask for it, works even when voice glow is off, and stops when you press **Stop test** or close the window.
- **What I see:** **Show voice glow** hides glows on your own screen only (token and camera). Below it, **Token glow** and **Camera glow** each have their own on/off checkbox (so you can keep only the token glow or only the camera glow) and their own color, size, brightness and opacity controls with a live preview, so the token glow and the camera halo can look different. They affect your own screen only; other players keep their own look. Each part's **Reset to default** restores only that part to the original green.
- **Privacy:** each player's browser measures its own mic *volume level* locally. No audio is sent, recorded or stored; only "talking / not talking" and a mic status are shared.
- **Consent:** the first time it's enabled, each player is asked before the mic is used. **No thanks** opts that player out.
- **Muted mics:** GMs see a muted-mic mark on the cameras of players whose mic is off, blocked or unavailable.
- **Voice chat mute:** voice glow listens to the mic directly, so Foundry's own A/V mute doesn't silence it. If you use push-to-talk in your voice app, turn on push-to-talk below; otherwise opt out if that's a problem.
- **Background tabs:** browsers throttle timers in hidden or fully covered tabs, so detection gets coarse (late or missed glows) while Foundry isn't visible.

**Push-to-talk:** if you use push-to-talk in Discord or another voice app, turn on **Push-to-talk: glow only while I hold my talk key** under My mic. You then glow only while you hold your talk key or mouse button *and* your mic is above the threshold, like Discord's own indicator. Set the same key as your voice app in **Configure Controls → RP Frame: push-to-talk** (no default), or pick **Mouse 4 (Back)** or **Mouse 5 (Forward)** under **Mouse button**; that button then doesn't trigger the browser's Back/Forward in Foundry. Foundry must be focused to see your key or button, so you won't glow while alt-tabbed to another window. **Test mic** follows the same rule while push-to-talk is on.

## StoryFrame integration

With StoryFrame active and **follow StoryFrame spotlight** enabled, RP Frame highlights an existing visible StoryFrame speaker matching the participant's assigned character or user ID. Add characters to StoryFrame first. RP Frame does not create/delete StoryFrame speakers or replace journals. Ending the scene restores the prior spotlight, unless the GM independently selected another speaker.

## API

`game.modules.get('rp-frame').api` exposes `getState()`, `isGmConnected()`, `start()`, `end()`, `join()`, `finish()`, `urgent()`, `hold()`, and `command(type, userId)`, plus `getPolls()`, `poll(type, data)` (`ask` with `{ question, options, anonymous }`, `answer` with `{ pollId, value }`, `close` and `clear` with `{ pollId }`) and `openPoll()`. With StoryFrame active, the same API is available at `game.storyframe.rpFrame`. Commands authenticate the actual socket sender; GM operations are rejected for players. `rpFrameStateChanged` receives a copy of each applied scene snapshot, `rpFramePollChanged` a copy of the poll list state.

## Development

Run `npm test` or `node --test tests/*.test.mjs`. State, persistence ordering, authenticated socket commands, GM connection races, speaker presentation, and StoryFrame integration are independently testable.

This module is a new implementation of the RP scene behavior developed for the local Raise My Hand fork. It does not import or require Raise My Hand's code, assets, settings, or sockets.
