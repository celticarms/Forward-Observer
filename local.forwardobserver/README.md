# Forward Observer 0.1.10

By **celticarms** for Dropnauts 0.1.0, build `d04f608e` (Steam 27749666). Single player.

## 0.1.10

The movable call for fire sheet now enters the HUD at its final size and isolates layout changes while dragging and resetting.

## Updating from 0.1.8

Allow **Run code** again if prompted and select **Reload mods**. The LD-1 keeps its equipment ID. The default call sheet now moves around the tactical intel panel when space allows. Dragging the header overrides automatic placement. Double-click the header to restore it.

The intel panel selector is an internal UI detail. If the game changes it, the sheet retains its normal position and drag controls. The voice crew still reports actual rounds fired, including the larger battery and grouped artillery salvos in this build.

## Updating from 0.1.7

Keep the same mod folder and allow **Run code** again when prompted. Then select **Reload mods** before loading your campaign. The LD-1 keeps its equipment ID. A local copy takes priority over a Workshop subscription.

Watchdog checks for a crewed aircraft that can fly a gun run before interrupting work, then checks again after the three-second lock. A bomber alone, a damaged or grounded wing, an ash storm or a site that prohibits air support no longer triggers repeated attempts. If a pilot is deployed, dead or in the medbay, Watchdog checks the next aircraft.

The observer checks fuel against ship or base supplies and accounts for a built flight deck. A stocked local airbase can still provide support when the ship is out of range. The game’s planner makes the final decision at launch.

## Getting started

Open **Mods → Open mods folder** and copy in the **local.forwardobserver** folder. Enable **Forward Observer**, allow **Run code** and select **Reload mods**. The script adds the equipment and automation together. Without consent there is no LD-1 in the armoury.

Build the Armoury and give a Recon the **LD-1** as their primary weapon for 25 ship supply. This trades their rifle for a non-damaging laser designator. On the tactical map, stop with a clear view of the enemy and set the observer to **Free fire**. That setting authorizes automatic spending of ship or base resources. Choose **Hold fire** to stop. Return fire also disallows automatic requests.

Leave the Recon on **Autonomous** if you want them to work between calls. As the red laser appears, the observer drops their current automatic job and stops picking up new ones. When the laser goes out, the game can assign work again. Manual stays Manual, and player orders still take priority. A Recon carrying cargo or another soldier waits until their hands are free.

## What Watchdog calls

| Eligible target within 150 m | Support | Minimum separation |
| --- | --- | --- |
| Hostile vehicle | One orbital main-gun round | 35 m |
| Three or more hostile infantry within 12 m of a marked soldier | Gun strafing run by a ready crewed aircraft | 50 m |

The observer checks vehicles first. A red line and ring show a three-second lock. The team shares one automatic request at a time and waits at least 60 simulation seconds between successful calls. The planner still checks supply, restrictions, available craft and orbital conditions. When the game checks the wing for launch, it can assign replacement pilots to other ready aircraft and draw from the ship's crew. The observer leaves an open planner or an outstanding player request alone when acquiring a new target.

The minimum distances are additional buffers around the mark. The observer also checks the planner's danger-close footprint. Moving the observer, losing sight, switching to Hold fire or detecting a friendly too close cancels the request while the observer can still stop it. Shells already fired and bullets already in flight cannot be recalled. The pilot follows the laser on approach and flies a fixed line during each pass. The ship tracks until it fires.

## Radio

Drag the teal header to move the call-for-fire sheet. Double-click the header to reset it. Air, orbital and shorter support reports share one position, saved in the local game profile. The sheet stays on screen when you resize the window.

Watchdog calls **“Target destroyed”** when the assigned aircraft or orbital shell kills the marked unit. The pilot reports the rounds fired and heads home. For orbital fire, Watchdog confirms destruction in the splash reply. Losing sight, downing a target or hitting another member of the group does not confirm a kill.

Three synthetic Watchdog voices rotate between missions. The same voice stays on the radio through the entire exchange, including cancellations. Watchdog alternates between spelling out A-F-A-T-D-S and saying a quick “AF-at-ds.” The pilot or ship matches that pronunciation when replying “Watchdog, AFATDS received.” The voice rotation uses no game random numbers.

Watchdog opens with the rough grid and “AFATDS inbound.” The AFATDS panel represents a digital nine-line within the mod. The air brief uses a virtual approach point called Anvil, 300 m back along the planner heading. The ship gets a separate nine-field main-gun request. The assigned crew acknowledges receipt, reads back the updated grid and elevation, then confirms the mission. Watchdog confirms the readback. The panel identifies the actual aircraft or ship and displays the last two transmissions.

The rough grid uses local X and Z rounded to the nearest ten metres. For a mark at X 123 m, Z 38 m, Watchdog says “one two, zero four.” Negative coordinates get a spoken “minus.” The opening grid stays fixed while Watchdog speaks. The crew reads back the current position in metres when its turn comes. The panel also shows metres. The planner receives the original unrounded laser mark.

Aircraft start transiting during the brief. The ship waits for the readback and fire command before submitting the shot. Shot and splash follow the game's round and impact events. Use normal speed for the best timing. Accelerated time can make speech lag the action. Voice volume follows the game's voice mixer.

While Forward Observer is enabled, it silences the four stock Bulwark radio clips for mission received, shot, splash and rounds complete. This applies to manual fire missions too, even if script consent is off. Watchdog and the mod’s ship crew keep their own dialogue. Danger-close warnings, extraction, air alerts and weapon sounds are unchanged. Disable the mod and reload to restore the stock clips.

The 704 offline clips include 40 alternate takes. Watchdog uses a field radio, the pilot a cockpit headset and the ship's fire control officer a cleaner channel. All voices were rendered locally with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) and [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx). No player recordings, downloads or speech software are needed to play.

## Weapon reports

On automatic gun runs, the pilot names the fitted gun during the readback. Dropnauts counts shots during each pass. The pilot reports the total across all passes on departure, and the panel shows the same count. A fighter with the heavy machine cannon refit calls out 40 mm. Stock fighter nose guns use the game's heavy machine gun designation. Other aircraft can report twin 30 mm cannons, a 20 mm chin gun, a rotary gun, a chin machine gun or a Gatling. Dropnauts gives no separate AP or HE designation for these aircraft guns.

The ship confirms its main gun and one heavy shell before the automatic fire order. The mod checks the dispatched mission against that readback. Aircraft refits change the callout automatically. A Shrike with the nose cannon refit calls twin 30 mm cannons. A stock Shrike calls the chin rotary gun. The game supplies one round count for the whole strike. The automatic target and weapon choices listed above are unchanged.

With a conscious LD-1 Recon in the field, player orders in the support planner also get a short crew report. This works on Hold fire. Selecting a weapon without dispatching it produces no call. A manual report never issues another order. These reports cover gun runs, rockets, bombs, cluster bombs, orbital guns, turret salvos, the lance, smoke and illumination. They exclude loiter patrols and transport pods.

Manual ship reports count shells fired, including partial salvos, and combine guns in one artillery volley. The main gun uses a heavy shell, the mega cannon a colossal shell and the precision lance a penetrator. Only the HE salvo is labeled high explosive. Gun runs and door guns use native shot counters. Bombs use the remaining payload. Rockets use the magazine change or, for aircraft without a magazine, the launcher's timer reset on each release.

## Compatibility and testing

The manifest lists the required weapon and aircraft tables, script methods and game hooks. The mod also depends on internal strike and blast attribution, squad job timing, tactical planning, loadouts, ammunition, line of sight, targeting and projection. A game update can change those interfaces. Third-party weapons may receive generic or no callouts. Automation and manual reports are disabled for active co-op sessions and visiting players. The equipment is gameplay content, so co-op still requires matching mods and consent.

There are no custom campaign fields or seed changes. The temporary lock and radio exchange reset on site changes and loads. Re-equip a conventional weapon before removing the mod. Use a separate save for testing.

The 0.1.8 integration checks use the installed game code from Steam build 27560714. The game restored isolated 0.1.6 and 0.1.7 saves in memory, encoded each again and restored it a second time. The same Recon retained the LD-1 and each campaign seed stayed unchanged. Cancelling a strike preserved the game’s 90-second position order. Multiplayer has not been playtested.

Earlier live single-player checks on 0.1.7 and game build `6e445fc1` used stationary targets with one hit point and normal game damage for automatic strikes. A Shrike downed the mark and killed a nearby soldier without triggering a false confirmation. A second run killed the mark. Watchdog confirmed that kill and the orbital tank kill once each, stayed in place during guidance and returned to work after release.

Two manual Kestrel runs on Hold fire matched the game's shot counter. The stock aircraft reported 24 rounds from the door LMG. After a refit, the same aircraft reported 25 rounds from the paired door guns.
