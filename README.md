# Forward Observer

**By [celticarms](https://github.com/celticarms)**

<img src="local.forwardobserver/preview.jpg" align="right" width="250" alt="A Recon marks a target with a laser designator">

Give a Recon the LD-1 laser designator in **Dropnauts**. Watchdog can call a strafing run on clustered infantry or request an orbital main-gun shot on a vehicle. The crew reads back the mark and reports its weapons and ammunition over the radio.

**[Subscribe on Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3859728260)** · **[Download the latest release](https://github.com/celticarms/Forward-Observer/releases/latest)** · **[Listen to the crew](examples/Armament-0.1.4.wav)**

## Voice actors wanted

I’m casting **Watchdog**, the **strike pilot** and **ship fire control** for the next set of radio recordings. [See the sample lines and reply to the casting call](https://github.com/celticarms/Forward-Observer/issues/1) with the role you’d like to try and your preferred credit name. A short, unfiltered voice sample is welcome.

## Start a mission

1. Subscribe on Steam or extract the release ZIP into the folder opened by **Mods → Open mods folder**. Use one installation method. A manual copy takes priority over Steam.
2. Enable **Forward Observer**, allow **Run code**, then select **Reload mods**.
3. Build the Armoury and equip a Recon with the **LD-1** for 25 ship supply. It replaces the primary rifle.
4. Stop within 150 m of a visible target and select **Free fire**. A red ring shows the three-second lock.

You can leave the Recon on **Autonomous**. Before pausing work for a gun run, Watchdog checks for an aircraft with an available pilot, enough fuel and the range to reach the target. If the first pilot is unavailable, Watchdog checks the next aircraft. Work resumes when the laser switches off. Soldiers carrying cargo or another soldier wait until their hands are free.

**Automatic requests spend normal support resources.** Select **Hold fire** to stop new calls. Shots already fired cannot be recalled.

## Call-for-fire sheet

Drag the teal header to move the nine-line. The air and orbital sheets remember the same position in your local profile. Double-click the header to reset it.

## Radio

Watchdog calls **“Target destroyed”** when the assigned strike kills the marked unit. [Hear the new air and orbital confirmations](examples/Target-destroyed-0.1.6.wav). A downed target or a kill by another shooter won’t trigger the call.

Forward Observer silences the four stock Bulwark fire-mission lines, including during manual missions. The mod’s ship replies still play. Danger-close warnings, extraction and air alerts keep their original audio.

Three synthetic Watchdog voices rotate between requests. The pilot or ship confirms the grid, elevation and weapon. Pilots report rounds fired across all passes when leaving the target. With an LD-1 Recon present, manual planner orders also receive short crew reports.

A stock Kestrel or Tiltrotor reports its single door light machine gun. The Kestrel keeps that gun with rocket pods. A paired door-gun refit changes the callout to “Door guns.” The crew reports only the rounds fired on that mission.

A refitted Shrike calls its twin 30 mm nose cannons. A stock Shrike calls its chin rotary gun. The round count covers the whole strike.

The package includes the voices for offline play. Hear a [gun run](examples/Air-radio-0.1.4.wav) or an [orbital mission](examples/Orbital-radio-0.1.4.wav).

## Compatibility

Forward Observer **0.1.8** supports Dropnauts build `0f1964a3` (Steam 27560714). The observer and LD-1 registered in a single-player Steam campaign. Automated checks covered strikes, job handling and loading 0.1.6 and 0.1.7 saves. Keep a separate save. The mod uses internal squad, planner and ammunition data that can change with game updates. After updating, allow **Run code** again if prompted and select **Reload mods**.

See the [player guide](local.forwardobserver/README.md) for target rules, cancellation, voice credits and compatibility. [Report an issue](https://github.com/celticarms/Forward-Observer/issues) with the game build, mod version and what happened.
