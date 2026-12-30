// GLOBAL VARIABLES //////////////////////////

var apcMode;
var padStyle;
var clipPress;
var clipLight;
var clipSecondary;
var clipMode;
var scenePress;
var sceneLight;
var sceneSecondary;
var sceneMode;
var knobIndex;
var deviceRingIndex;

var noteArr, ccArr, noteControl, name, desc, i, j, k, n, v, c;  // Creating these later can lose incoming MIDI

var restoreDelay = 1.0;                     // Seconds to wait after connecting, the controller needs 0.4 to start
var faderDelay = 0.1;                       // Seconds for the controller to report its faders
var restoreRequested = false;               // Set to true to send everything again
var restoreDue = false;
var resendDue = false;
var restoreTimer = 0;
var readyTimer = 0;
var ignoreFaders = false;

var buttons = [
    "pan", 87,
    "sends", 88,
    "user", 89,
    "metronome", 90,
    "play", 91,
    "record", 93,
    "session", 102,

    "tapTempo", 99,                         // Top, No Light
    "nudge", 100,                           // Top, No Light
    "nudge_", 101,                          // Top, No Light

    "_1_DeviceLeft", 58,
    "_2_DeviceRight", 59,
    "_3_BankLeft", 60,
    "_4_BankRight", 61,
    "_5_DeviceOn_Off", 62,
    "_6_DeviceLock", 63,
    "_7_Clip_DeviceView", 64,
    "_8_DetailView", 65,
    "bank", 103,
    "shift", 98,                            // Bottom, No Light

    "up", 94,                               // Bank Select, No Light
    "right", 96,                            // Bank Select, No Light
    "down", 95,                             // Bank Select, No Light
    "left", 97                              // Bank Select, No Light
];

var padColours = [                          // Colors 0-127, from Additional Files/APC40_MkII_Colours_Velocity.json
    0x000000, 0x1E1E1E, 0x7F7F7F, 0xFFFFFF, 0xFF4C4C, 0xFF0000, 0x590000, 0x190000,
    0xFFBD6C, 0xFF5400, 0x591D00, 0x271B00, 0xFFFF4C, 0xFFFF00, 0x595900, 0x191900,
    0x88FF4C, 0x54FF00, 0x1D5900, 0x142B00, 0x4CFF4C, 0x00FF00, 0x005900, 0x001900,
    0x4CFF5E, 0x00FF19, 0x00590D, 0x001902, 0x4CFF88, 0x00FF55, 0x00591D, 0x001F12,
    0x4CFFB7, 0x00FF99, 0x005935, 0x001912, 0x4CC3FF, 0x00A9FF, 0x004152, 0x001019,
    0x4C88FF, 0x0055FF, 0x001D59, 0x000819, 0x4C4CFF, 0x0000FF, 0x000059, 0x000019,
    0x874CFF, 0x5400FF, 0x190064, 0x0F0030, 0xFF4CFF, 0xFF00FF, 0x590059, 0x190019,
    0xFF4C87, 0xFF0054, 0x59001D, 0x220013, 0xFF1500, 0x993500, 0x795100, 0x436400,
    0x033900, 0x005735, 0x00547F, 0x0000FF, 0x00454F, 0x2500CC, 0x7F7F7F, 0x202020,
    0xFF0000, 0xBDFF2D, 0xAFED06, 0x64FF09, 0x108B00, 0x00FF87, 0x00A9FF, 0x002AFF,
    0x3F00FF, 0x7A00FF, 0xB21A7D, 0x402100, 0xFF4A00, 0x88E106, 0x72FF15, 0x00FF00,
    0x3BFF26, 0x59FF71, 0x38FFCC, 0x5B8AFF, 0x3151C6, 0x877FE9, 0xD31DFF, 0xFF005D,
    0xFF7F00, 0xB9B000, 0x90FF00, 0x835D07, 0x392B00, 0x144C10, 0x0D5038, 0x15152A,
    0x16205A, 0x693C1C, 0xA8000A, 0xDE513D, 0xD86A1C, 0xFFE126, 0x9EE12F, 0x67B50F,
    0x1E1E30, 0xDCFF6B, 0x80FFBD, 0x9A99FF, 0x8E66FF, 0x404040, 0x757575, 0xE0FFFF,
    0xA00000, 0x350000, 0x1AD000, 0x074200, 0xB9B000, 0x3F3100, 0xB35F00, 0x4B1502
];

// CHATAIGNE FUNCTIONS ///////////////////////

function init() {
    noteArr = noteArray();                                          // Create Note Buffer
    ccArr = ccArray();                                              // Create CC Buffer
    setInterface();                                                 // Tidy Interface
    var refresh = local.parameters.controllerMode.get()[0];         // Check if the Noisette is new
    if (refresh >= 0) {
        apcMode = setAPC40mode(refresh);                            // Reset Controller
        knobIndex = setKnobLayout(refresh);                         // Reload Knob Layout
        padStyle = setPadStyle(local.parameters.padLayout.get());   // Reload Pad Layout
    };
    if (!local.values.connection.ready.get()) { restoreLights(true); };
    script.setUpdateRate(20);
    restoreRequested = true;
};

function update(deltaTime) {                // Times a restore, moduleValueChanged() sends it
    if (restoreRequested) {
        restoreRequested = false;
        restoreDue = false;
        ignoreFaders = false;
        restoreTimer = isOutputOpen() ? restoreDelay : 0;
        readyTimer = 0;
        local.values.connection.ready.set(false);
    } else if (restoreTimer > 0) {
        restoreTimer = restoreTimer - deltaTime;
        if (restoreTimer <= 0) {
            readyTimer = 0;
            restoreDue = true;
            local.values.connection.ready.set(false);               // Always notifies, see module.json
        };
    } else if (readyTimer > 0) {
        readyTimer = readyTimer - deltaTime;
        if (readyTimer <= 0) {
            ignoreFaders = false;
            local.values.connection.ready.set(isOutputOpen());
        };
    };
};

// MODULE SPECIFIC FUNCTIONS /////////////////

function moduleParameterChanged(param) {
    if (param.isParameter()) {
        if (param.name == "controllerMode") {
            apcMode = setAPC40mode(param.get()[0]);
            knobIndex = setKnobLayout(apcMode);
            restoreRequested = true;
        } else if (param.name == "padLayout") {
            padStyle = setPadStyle(param.get());
            restoreLights(true);
        } else if (param.name == "devices" || param.name == "isConnected") {
            if (!local.parameters.isConnected.get()) { releaseButtons(); };
            restoreRequested = true;
        } else if (param.name == "debug") {
            debug(param);
        } else if (param.getParent().name == "colourFinder") {
            findColour(param);
        } else if (param.getParent().name == "setByGroup") {
            ringModeGroup(param);
        } else {
            ringModeSingle(param);
        };
    } else if (param.name == "resend") {
        resend();
    } else {
        clearPads(param);
    };
};

function moduleValueChanged(value) {
    if (value.name == "ready") {
        if (restoreDue || resendDue) {
            var sendOff = resendDue;
            restoreDue = false;
            resendDue = false;
            restoreController(sendOff);
            readyTimer = faderDelay;
        };
        return;
    };
    if (value.getParent().name != "press"
        && (value.getControlAddress().contains("pads")
            || value.getControlAddress().contains("buttons"))) {

        if (value.isCleared) {                                      // Already sent by clearPads()
            value.isCleared = false;
            if (value.get() == 0) { return; };
        };
        var noteControl = parseNoteControl(noteArr, value);
        if (noteControl == null) { return; };                       // No matching Note
        var n = noteControl[0];
        var control = noteControl[1];

        if ((n <= 39) || (n >= 82 && n <= 86)) {                    // Clip and Scene Pads
            var light = noteArr[n][1];
            var mode = noteArr[n][2].get();
            var secondary = noteArr[n][3].get();
            if (control == 3 && mode == 0) { return; };             // Secondary Light only shows in the other Modes
            if (control == 3 && secondary > 0 && light.sentColour == light.get()) {
                localNote(mode + 1, n, secondary);                  // Sending Light again would restart the blinking
            } else {
                if ((control != 1 || light.sentColour > 0) && mode > 0 && secondary == 0) { localNote(1, n, 0); };    // Clear Primary colour, or it shows between blinks
                localPad(n, light.get(), mode, secondary);          // Nb. Secondary colour continues to light if Primary 'Off'
            };
        } else if (n == 52 || n == 66) {                            // Clip Stop and Crossfade Assign
            localNote(control, n, value.get());
        } else if (n >= 48 && n <= 51) {                            // Record Arm / Solo / Mute / Track Select
            localNote(control, n, value.get());
        } else {
            localNote(1, n, value.get());
        };
    };
    if (value.getParent().name.contains("Knobs")) {
        noteControl = parseNoteControl(ccArr, value);
        n = noteControl[0];
        c = noteControl[1];
        local.sendCC(c, n, Math.round(value.get() * 127));
    };
};

// MIDI MODULE SPECIFIC FUNCTIONS ////////////

function noteOnEvent(channel, pitch) {
    if ((pitch >= 48 && pitch <= 52) || (pitch == 66)) {            // Track Control Pads
        setControl(noteArr[pitch][channel][0], true);
    } else {                                                        // Any other buttons
        setControl(noteArr[pitch][0], true);
    };
};

function noteOffEvent(channel, pitch) {
    if ((pitch >= 48 && pitch <= 52) || (pitch == 66)) {            // Track Control Pads
        setControl(noteArr[pitch][channel][0], false);
    } else                                                          // Any other button
        setControl(noteArr[pitch][0], false);
};

function ccEvent(channel, number, value) {
    if (ignoreFaders && (number == 7 || number == 14 || number == 15)) { return; };
    if (number == 7) {                                              // Track Faders 
        setControl(ccArr[number][channel][0], value / 127);
    } else if (number == 15) {                                      // Crossfader 
        setControl(ccArr[number][0], (value / 127) * 2 - 1);
    } else if ((number == 13 || number == 47)) {                    // Tempo and Cue Level
        if (value > 63) { value = value - 128; };
        setControl(ccArr[number][0], value);
    } else if ((number == 14) || (number >= 48 && number <= 55)) {  // Master Fader and Track Knobs
        setControl(ccArr[number][0], value / 127);
    } else if (number >= 16 && number <= 23) {                      // Device Knobs
        setControl(ccArr[number][channel], value / 127);
    } else                                                          // Footswitch
        setControl(ccArr[number][0], value);
};

// THIS MODULE SPECIFIC FUNCTIONS ////////////

// SETUP /////////////////////////////////////

function noteArray() {                      // Note Buffer

    /* CONSTRUCT NOTE ARRAY AND POPULATE /////
    
    Format is:
    
    noteArr[MIDI Note][0] Press
                      [1] Light
                      [2] Mode (if available)
                      [3] Secondary Light (if available)
                    
    For notes that cover multiple tracks, format is:
    
    noteArr[MIDI Note][Track Number][0] Press
                                    [1] Light
                                                                
    ////////////////////////////////////////*/

    var noteArr = [];

    for (var i = 0; i < 104; i++) { noteArr[i] = []; };

    for (var i = 48; i < 53; i++) { noteArr[i] = [[], [], [], [], [], [], [], [], []]; };

    noteArr[66] = [[], [], [], [], [], [], [], [], []];

    for (var i = 1; i < 9; i++) {
        var name = "track" + i;
        noteArr[48][i][0] = local.values.pads.trackControls.record_Arm__.press.getChild(name);
        noteArr[48][i][1] = local.values.pads.trackControls.record_Arm__.light.getChild(name);
        noteArr[49][i][0] = local.values.pads.trackControls.solo_S_.press.getChild(name);
        noteArr[49][i][1] = local.values.pads.trackControls.solo_S_.light.getChild(name);
        noteArr[50][i][0] = local.values.pads.trackControls.mute_1_8_.press.getChild(name);
        noteArr[50][i][1] = local.values.pads.trackControls.mute_1_8_.light.getChild(name);
        noteArr[51][i][0] = local.values.pads.trackControls.trackSelectors.press.getChild(name);
        noteArr[51][i][1] = local.values.pads.trackControls.trackSelectors.light.getChild(name);
        noteArr[52][i][0] = local.values.pads.clipStop.press.getChild(name);
        noteArr[52][i][1] = local.values.pads.clipStop.light.getChild(name);
        noteArr[66][i][0] = local.values.pads.trackControls.crossfadeAssign_AB_.press.getChild(name);
        noteArr[66][i][1] = local.values.pads.trackControls.crossfadeAssign_AB_.light.getChild(name);
    };

    for (var i = 0; i < 20; i = i + 2) {
        noteArr[buttons[i + 1]][0] = local.values.buttons.topSection.press.getChild(buttons[i]);
    };

    for (var i = 0; i < 14; i = i + 2) {
        noteArr[buttons[i + 1]][1] = local.values.buttons.topSection.light.getChild(buttons[i]);
    };

    for (var i = 20; i < 40; i = i + 2) {
        noteArr[buttons[i + 1]][0] = local.values.buttons.bottomSection.press.getChild(buttons[i]);
    };
    for (var i = 20; i < 38; i = i + 2) {
        noteArr[buttons[i + 1]][1] = local.values.buttons.bottomSection.light.getChild(buttons[i]);
    };

    for (var i = 40; i < 48; i = i + 2) {
        noteArr[buttons[i + 1]][0] = local.values.buttons.bankSelect.getChild(buttons[i]);
    };

    noteArr[80][0] = local.values.pads.trackControls.trackSelectors.press.master;
    noteArr[80][1] = local.values.pads.trackControls.trackSelectors.light.master;
    noteArr[81][0] = local.values.pads.clipStop.press.stopAllClips;

    noteArr[40][0] = local.parameters.clearAndResetPads.clearClipPads;
    noteArr[40][1] = local.parameters.clearAndResetPads.clearScenePads;
    noteArr[40][2] = local.parameters.clearAndResetPads.resetClipPadMode;
    noteArr[40][3] = local.parameters.clearAndResetPads.resetScenePadMode;

    return noteArr;
};

function ccArray() {                        // CC Buffer

    /* CONSTRUCT CC ARRAY AND POPULATE ///////

    Format is:
    
    ccArr[MIDI Note][0] value
                    [1] param 
                    
    For CC Notes that cover multiple tracks, format is:

    ccArr[MIDI Note][Track Number][0] value
                                  [1] param
                                  
    ////////////////////////////////////////*/

    var ccArr = [];

    for (var i = 0; i < 65; i++) { ccArr[i] = []; };

    ccArr[7] = [[], [], [], [], [], [], [], [], []];

    for (var i = 16; i < 32; i++) { ccArr[i] = [[], [], [], [], [], [], [], [], [], []]; };

    for (var i = 1; i < 9; i++) {               // Track Fader
        var name = "track" + i;
        ccArr[7][i][0] = local.values.faders.getChild(name);
    };

    ccArr[13][0] = local.values.knobs.rotaryEncoders.tempo;
    ccArr[14][0] = local.values.faders.master;
    ccArr[15][0] = local.values.faders.crossfader;

    ccArr[47][0] = local.values.knobs.rotaryEncoders.cueLevel;

    for (var i = 48; i < 56; i++) {
        var name = "_" + (i - 47) + "_";
        ccArr[i][0] = local.values.knobs.trackKnobs_Top_.getChild(name);
    };

    for (var i = 56; i < 64; i++) {
        var name = "_" + (i - 55) + "_";
        ccArr[i][0] = local.parameters.ledRingModes.trackKnobs_Top_.getChild(name);
    };

    ccArr[64][0] = local.values.footswitch.footswitch;

    ccArr[40][0] = local.parameters.ledRingModes.setByGroup.getChild("allTrackKnobs_Top_");
    ccArr[40][10] = local.parameters.ledRingModes.setByGroup.getChild("allDeviceKnobs_Right_");
    ccArr[40][11] = local.parameters.ledRingModes.setByGroup.getChild("all");

    return ccArr;
};

function setInterface() {                   // Tidy Interface

    local.parameters.pass_through.setCollapsed(true);
    local.values.infos.setCollapsed(true);
    local.values.tempo.setCollapsed(true);
    local.values.mtc.setCollapsed(true);
    local.scripts.setCollapsed(true);
    local.commandTester.setCollapsed(true);
    local.templates.setCollapsed(true);
};

function setAPC40mode(mode) {               // Set APC40 Mode, Return apcMode
    var modeSysex = mode + 64;
    var modeNames = ["Generic", "Ableton Live", "Alternate Ableton Live"];
    local.sendSysex(71, 127, 41, 96, 0, 4, modeSysex, 8, 2, 1);
    script.log("APC40 MkII set to " + modeNames[mode] + " Mode with Sysex Message ");
    return mode;
};

function setKnobLayout(apcMode) {           // Create and name Knobs depending on APC40 Mode
    for (var i = 16; i < 24; i++) { ccArr[i][0] = [true]; }
    for (var i = 24; i < 32; i++) { ccArr[i][0] = [true]; }
    if (apcMode == 0) {                    // Generic Mode

        for (var i = 1; i < 9; i++) {       // Remove Device Knobs One Bank Ring and Values
            name = "(" + i + ")";
            local.values.knobs.deviceKnobs_Right_.removeParameter(name);
            local.parameters.ledRingModes.deviceKnobs_Right_.removeParameter(name);
        };

        for (var j = 1; j < 9; j++) {       // Add Tracks 1-8 to Ring And Values
            for (var i = 1; i < 9; i++) {
                var name = "Track " + j + " (" + i + ")";
                var desc = "Track " + j + ", Knob " + i;
                local.values.knobs.deviceKnobs_Right_.addFloatParameter(name, desc, 0, 0, 1);
                local.parameters.ledRingModes.deviceKnobs_Right_.addEnumParameter(name, desc, "Single", 1, "Volume", 2, "Pan", 3, "Off", 0);
            };
        };

        for (var i = 1; i < 9; i++) {       // Add Master to Ring And Values
            name = "Master (" + i + ")";
            desc = "Master, Knob " + i;
            local.values.knobs.deviceKnobs_Right_.addFloatParameter(name, desc, 0, 0, 1);
            local.parameters.ledRingModes.deviceKnobs_Right_.addEnumParameter(name, desc, "Single", 1, "Volume", 2, "Pan", 3, "Off", 0);
        };

        for (var i = 1; i < 9; i++) {       // Add Tracks 1-8 Or Group Set
            name = "Track " + i;
            desc = "Set LED Ring Mode";
            local.parameters.ledRingModes.setByGroup.addEnumParameter(name, desc, "Single", 1, "Volume", 2, "Pan", 3, "Off", 0);
            ccArr[40][i] = local.parameters.ledRingModes.setByGroup.getChild(name);
            ccArr[40][i].setAttribute("alwaysNotify", true);        // Apply the same choice again
        };

        local.parameters.ledRingModes.setByGroup.addEnumParameter("Master", "Set Master Knob Rings", "Single", 1, "Volume", 2, "Pan", 3, "Off", 0);
        ccArr[40][9] = local.parameters.ledRingModes.setByGroup.getChild("Master");
        ccArr[40][9].setAttribute("alwaysNotify", true);
        knobIndex = local.values.knobs.deviceKnobs_Right_.getControllables(true, false);
        deviceRingIndex = local.parameters.ledRingModes.deviceKnobs_Right_.getControllables(true, false);

        var r = -1;
        for (var y = 1; y < 10; y++) {
            for (var x = 16; x < 24; x++) {
                r++;
                ccArr[x][y] = knobIndex[r];
                ccArr[x + 8][y] = deviceRingIndex[r];
            };
        };

    } else if (apcMode > 0) {

        for (j = 1; j < 9; j++) {
            for (var i = 1; i < 9; i++) {
                name = "Track " + j + " (" + i + ")";
                local.values.knobs.deviceKnobs_Right_.removeParameter(name);
                local.parameters.ledRingModes.deviceKnobs_Right_.removeParameter(name);
            };
        };

        for (var i = 1; i < 9; i++) {
            name = "Master (" + i + ")";
            local.values.knobs.deviceKnobs_Right_.removeParameter(name);
            local.parameters.ledRingModes.deviceKnobs_Right_.removeParameter(name);
        };

        for (var i = 1; i < 9; i++) {
            name = name = "track" + i;
            local.parameters.ledRingModes.setByGroup.removeParameter(name);
        };

        local.parameters.ledRingModes.setByGroup.removeParameter("master");

        for (var i = 1; i < 9; i++) {
            name = "(" + i + ")";
            desc = "Device Knob " + i;
            local.values.knobs.deviceKnobs_Right_.addFloatParameter(name, desc, 0, 0, 1);
            local.parameters.ledRingModes.deviceKnobs_Right_.addEnumParameter(name, desc, "Single", 1, "Volume", 2, "Pan", 3, "Off", 0);
        };

        knobIndex = local.values.knobs.deviceKnobs_Right_.getControllables(true, false);
        deviceRingIndex = local.parameters.ledRingModes.deviceKnobs_Right_.getControllables(true, false);

        for (var i = 16; i < 24; i++) {
            ccArr[i][1] = knobIndex[i - 16];
            ccArr[i + 8][1] = deviceRingIndex[i - 16];
        };
    };
    return knobIndex;
};

function setPadStyle(padStyle) {            // Create and name Clip and Scene Launch Pads 

    var descPress = "Press the button, you know you want to.";
    var descLight = "Choose the pad colour.";
    var descSecondary = "Choose a second colour for Oneshot, Pulsing and Blinking. At 0 the pad only uses Light.";
    var descMode = "Set the way the pad lights.";

    var firstNames = ["Row 1 > Clip 1", "Track 1 > Clip 1", "Layer 1 > Clip 1"];
    var firstPad = local.values.pads.clipLaunch.light.getControllables(true, false)[0];

    if (firstPad == null || firstPad.niceName != firstNames[padStyle]) {    // Keep pads and their colors if the layout is the same
        local.values.pads.clipLaunch.press.clear(false, true);
        local.values.pads.clipLaunch.light.clear(false, true);
        local.values.pads.clipLaunch.secondaryLight.clear(false, true);
        local.values.pads.clipLaunch.mode.clear(false, true);

        local.values.pads.sceneLaunch.press.clear(false, true);
        local.values.pads.sceneLaunch.light.clear(false, true);
        local.values.pads.sceneLaunch.secondaryLight.clear(false, true);
        local.values.pads.sceneLaunch.mode.clear(false, true);
    };

    if (padStyle == 1) {                    // Ableton Style
        for (j = 1; j < 9; j++) {
            for (k = 1; k < 6; k++) {       // Create Clip Launch Controls
                var name = "Track " + j + " > Clip " + k;
                constructClipLaunch(name, descPress, descLight, descSecondary, descMode);
            };
        };

        for (i = 1; i < 6; i++) {           // Create Scene Launch Controls
            name = "Scene " + i;
            constructSceneLaunch(name, descPress, descLight, descSecondary, descMode);
        };

        var padIndex = [];
        for (var x = 0; x < 8; x++) {
            for (var y = 32; y >= 0; y = y - 8) {
                padIndex.push(x + y);
            };
        };

        clipPress = local.values.pads.clipLaunch.press.getControllables(true, false);
        clipLight = local.values.pads.clipLaunch.light.getControllables(true, false);
        clipSecondary = local.values.pads.clipLaunch.secondaryLight.getControllables(true, false);
        clipMode = local.values.pads.clipLaunch.mode.getControllables(true, false);

        scenePress = local.values.pads.sceneLaunch.press.getControllables(true, false);
        sceneLight = local.values.pads.sceneLaunch.light.getControllables(true, false);
        sceneSecondary = local.values.pads.sceneLaunch.secondaryLight.getControllables(true, false);
        sceneMode = local.values.pads.sceneLaunch.mode.getControllables(true, false);

        for (var i = 0; i < 40; i++) {
            noteArr[padIndex[i]][0] = clipPress[i];
            clipPress[i].setAttribute("readonly", true);
            noteArr[padIndex[i]][1] = clipLight[i];
            noteArr[padIndex[i]][2] = clipMode[i];
            noteArr[padIndex[i]][3] = clipSecondary[i];
        };

        for (var i = 0; i < 5; i++) {
            noteArr[i + 82][0] = scenePress[i];
            scenePress[i].setAttribute("readonly", true);
            noteArr[i + 82][1] = sceneLight[i];
            noteArr[i + 82][2] = sceneMode[i];
            noteArr[i + 82][3] = sceneSecondary[i];
        };

    } else if (padStyle == 2) {             // Resolume Style

        for (k = 1; k < 6; k++) {
            for (j = 1; j < 9; j++) {
                name = "Layer " + k + " > Clip " + j;
                constructClipLaunch(name, descPress, descLight, descSecondary, descMode);
            };
        };

        for (var i = 1; i < 6; i++) {       // Create Scene Launch Controls
            name = "Layer " + i;
            constructSceneLaunch(name, descPress, descLight, descSecondary, descMode);
        };

        clipPress = local.values.pads.clipLaunch.press.getControllables(true, false);
        clipLight = local.values.pads.clipLaunch.light.getControllables(true, false);
        clipSecondary = local.values.pads.clipLaunch.secondaryLight.getControllables(true, false);
        clipMode = local.values.pads.clipLaunch.mode.getControllables(true, false);

        scenePress = local.values.pads.sceneLaunch.press.getControllables(true, false);
        sceneLight = local.values.pads.sceneLaunch.light.getControllables(true, false);
        sceneSecondary = local.values.pads.sceneLaunch.secondaryLight.getControllables(true, false);
        sceneMode = local.values.pads.sceneLaunch.mode.getControllables(true, false);

        for (var i = 0; i < 40; i++) {
            noteArr[i][0] = clipPress[i];
            clipPress[i].setAttribute("readonly", true);
            noteArr[i][1] = clipLight[i];
            noteArr[i][2] = clipMode[i];
            noteArr[i][3] = clipSecondary[i];
        };

        var j = 5;

        for (var i = 0; i < 5; i++) {
            j--;
            noteArr[i + 82][0] = scenePress[j];
            scenePress[j].setAttribute("readonly", true);
            noteArr[i + 82][1] = sceneLight[j];
            noteArr[i + 82][2] = sceneMode[j];
            noteArr[i + 82][3] = sceneSecondary[j];
        };

    } else if (padStyle == 0) {             // Default

        for (k = 1; k < 6; k++) {
            for (j = 1; j < 9; j++) {
                name = "Row " + k + " > Clip " + j;
                constructClipLaunch(name, descPress, descLight, descSecondary, descMode);
            };
        };

        for (var i = 1; i < 6; i++) {       // Create Scene Launch Controls
            name = "Row " + i;
            constructSceneLaunch(name, descPress, descLight, descSecondary, descMode);
        };

        var padIndex = [];
        for (var y = 32; y >= 0; y = y - 8) {
            for (var x = 0; x < 8; x++) {
                padIndex.push(x + y);
            };
        };

        clipPress = local.values.pads.clipLaunch.press.getControllables(true, false);
        clipLight = local.values.pads.clipLaunch.light.getControllables(true, false);
        clipSecondary = local.values.pads.clipLaunch.secondaryLight.getControllables(true, false);
        clipMode = local.values.pads.clipLaunch.mode.getControllables(true, false);

        scenePress = local.values.pads.sceneLaunch.press.getControllables(true, false);
        sceneLight = local.values.pads.sceneLaunch.light.getControllables(true, false);
        sceneSecondary = local.values.pads.sceneLaunch.secondaryLight.getControllables(true, false);
        sceneMode = local.values.pads.sceneLaunch.mode.getControllables(true, false);

        for (var i = 0; i < 40; i++) {
            noteArr[i][0] = clipPress[padIndex[i]];
            clipPress[i].setAttribute("readOnly", true);
            noteArr[i][1] = clipLight[padIndex[i]];
            noteArr[i][2] = clipMode[padIndex[i]];
            noteArr[i][3] = clipSecondary[padIndex[i]];
        };

        for (var i = 0; i < 5; i++) {
            noteArr[i + 82][0] = scenePress[i];
            scenePress[i].setAttribute("readOnly", true);
            noteArr[i + 82][1] = sceneLight[i];
            noteArr[i + 82][2] = sceneMode[i];
            noteArr[i + 82][3] = sceneSecondary[i];
        };
    };
    return padStyle;
};

// CONNECTION ////////////////////////////////

function isOutputOpen() {
    return local.parameters.isConnected.get() && (local.parameters.devices.get()[1] != "");
};

function releaseButtons() {                 // An unplugged controller cannot send the release of a held button
    for (var n = 0; n < 104; n++) {
        if (n == 40) { continue; };                             // Clear and reset triggers
        if (apcMode == 0 && isToggle(n)) { continue; };         // On without being held
        var channels = isTrackNote(n) ? 8 : 1;
        for (var c = 1; c <= channels; c++) { noteOffEvent(c, n); };
    };
    ccEvent(1, 64, 0);                      // Footswitch
};

function resend() {                         // Runs on any thread, moduleValueChanged() sends it
    resendDue = true;
    local.values.connection.ready.set(false);
};

function restoreController(sendOff) {       // Send everything the controller forgets without power
    ignoreFaders = !local.parameters.utilities.readFadersOnConnect.get();   // The controller reports them after the Mode
    var mode = local.parameters.controllerMode.get()[0];
    if (mode >= 0) { setAPC40mode(mode); };
    restoreKnobs();
    restoreLights(sendOff);
};

function restoreKnobs() {
    var channels = (apcMode == 0) ? 10 : 2;             // Tracks 2-8 and Master in Generic Mode only
    for (var n = 63; n >= 16; n--) {                    // Backwards, to send each Ring Mode before its knob
        if (n >= 32 && n <= 47) { continue; };          // Not a knob
        var isRingMode = (n >= 56) || (n <= 31 && n >= 24);
        for (var c = 0; c < channels; c++) {
            var control = ccArr[n][c];
            if (control.name == null) { continue; };    // Not used in this Mode
            local.sendCC(c, n, isRingMode ? control.get() : Math.round(control.get() * 127));
        };
    };
};

function restoreLights(sendOff) {           // Without "Off", LEDs lit by Chataigne's own MIDI Commands stay on
    for (var n = 0; n < 104; n++) {
        var channels = isTrackNote(n) ? 8 : 1;
        for (var c = 1; c <= channels; c++) { restoreLight(c, n, sendOff); };
    };
};

function restoreLight(c, n, sendOff) {
    var light = getLight(c, n);
    if (light.name == null) { return; };
    if (light.sentColour === undefined) {                           // Nothing was sent yet
        rememberLight(c, n, 0);
        if (isPad(n)) {                     // For clearValue(), adding it later on the MIDI thread is not safe
            for (var i = 1; i < 4; i++) { noteArr[n][i].isCleared = false; };
        };
    };
    var colour = light.sentColour;
    var effect = light.sentEffect;
    var effectColour = light.sentEffectColour;

    if (apcMode == 0 && !isPad(n)) { sendOff = false; };            // It would switch off a button toggled in Generic Mode
    if (colour > 0 || sendOff) { localNote(c, n, colour); };
    if (effect > 1) { localNote(effect, n, effectColour); };
};

function rememberLight(c, n, v) {           // Keep the last Message to each LED (from a value or a command)
    var light = getLight(c, n);
    if (light.name == null) { return; };
    if (isPad(n) && c > 1) {                // The Primary Colour stays underneath
        light.sentEffect = c;
        light.sentEffectColour = v;
    } else {
        light.sentColour = v;
        light.sentEffect = 1;
        light.sentEffectColour = 0;
    };
};

// UTILITIES /////////////////////////////////

function debug(param) {
    if (param.get() == true) {
        local.logIncoming.set(true);
        local.logOutgoing.set(true);
        local.scripts.aPC40_MkII.enableLog.set(true);
    } else {
        local.logIncoming.set(false);
        local.logOutgoing.set(false);
        local.scripts.aPC40_MkII.enableLog.set(false);
    };
};

// COLOUR FINDER /////////////////////////////

function findColour(param) {                // Colour and Number follow each other
    var finder = local.parameters.colourFinder;
    if (param.name == "colour") { finder.number.set(nearestColour(param.get(), finder.number.get())); };
    finder.colour.set(padColour(finder.number.get()));
};

function nearestColour(colour, number) {    // Keeps the number if no other is closer, some colors are there twice
    var nearest = colourDistance(colour, padColour(number));
    for (var i = 0; i < padColours.length; i++) {
        var distance = colourDistance(colour, padColour(i));
        if (distance < nearest) {
            nearest = distance;
            number = i;
        };
    };
    return number;
};

function colourDistance(a, b) {             // The eye notices green the most and red the least
    var red = a[0] - b[0];
    var green = a[1] - b[1];
    var blue = a[2] - b[2];
    return 2 * red * red + 4 * green * green + 3 * blue * blue;
};

function padColour(number) {                // Red, green, blue and alpha, 0-1
    var rgb = padColours[number];
    return [((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1];
};

// LIGHT PARAMS //////////////////////////////

function clearPads(param) {
    var isClip = param.name.contains("Clip");
    var isReset = param.name.contains("reset");
    var last = isClip ? 39 : 86;
    for (var i = isClip ? 0 : 82; i <= last; i++) {
        var light = noteArr[i][1];
        var colour = 0;
        if (isReset) {                      // Keep the pad lit, also by a command
            colour = (light.sentColour > 0) ? light.sentColour : light.sentEffectColour;
        } else {
            clearValue(light, 0);
            clearValue(noteArr[i][3], 0);
        };
        clearValue(noteArr[i][2], "Primary Colour");
        if (!isReset || colour > 0) { localNote(1, i, colour); };
    };
};

function clearValue(control, value) {       // Without sending it, which could undo a command that follows
    if (control.name == null || control.get() == 0) { return; };
    control.isCleared = true;
    control.set(value);
};

function ringModeSingle(param) {
    var noteControl = parseNoteControl(ccArr, param);
    if (noteControl == null) { return; };                           // Not a Ring Mode
    var n = noteControl[0];
    var c = noteControl[1];
    local.sendCC(c, n, param.get());
};

function ringModeGroup(param) {
    if (param == ccArr[40][11]) {
        ringModeGroupTrack(param);
        ringModeGroupDevice(param);
    } else if (param == ccArr[40][0]) {
        ringModeGroupTrack(param);
    } else {
        ringModeGroupDevice(param);
    };
};

function ringModeGroupTrack(param) {
    for (var i = 56; i < 64; i++) {
        ccArr[i][0].setData(param.get());
    };
};

function ringModeGroupDevice(param) {
    if (param == ccArr[40][10] || param == ccArr[40][11]) {
        for (var i = 0; i < deviceRingIndex.length; i++) {
            deviceRingIndex[i].setData(param.get());
        };
    } else {
        var noteControl = parseNoteControl(ccArr, param);
        var c = noteControl[1];
        for (var i = c * 8 - 8; i < c * 8; i++) {
            deviceRingIndex[i].setData(param.get());
        };
    };
};

// COMMANDS //////////////////////////////////

function setClipLaunch(padStyle, row, track, layer, clipr, clipt, clipl, usePicker, v, picked, c, secondary, pickedSecondary) {
    if (padStyle == "") { return; };        // No layout selected
    if (usePicker == 1) {
        v = nearestColour(picked, 0);
        secondary = nearestColour(pickedSecondary, 0);
    };
    if (padStyle == 0) {                    // Default
        n = (5 - row) * 8 + clipr - 1;
    } else if (padStyle == 1) {             // Ableton
        n = 40 - clipt * 8 + track - 1;
    } else if (padStyle == 2) {             // Resolume
        n = (layer - 1) * 8 + clipl - 1;
    };
    localPad(n, v, c, secondary);
};

function setSceneLaunch(padStyle, row, scene, layer, usePicker, v, picked, c, secondary, pickedSecondary) {
    if (padStyle == "") { return; };        // No layout selected
    if (usePicker == 1) {
        v = nearestColour(picked, 0);
        secondary = nearestColour(pickedSecondary, 0);
    };
    if (padStyle == 0) {
        n = row;
    } else if (padStyle == 1) {
        n = scene;
    } else if (padStyle == 2) {
        n = layer;
    };
    localPad(n, v, c, secondary);
};

function setClipStop(c, state, onoff) {
    if (c == 81) { c = 1; n = 81; v = onoff; }
    else { n = 52; v = state; };
    localNote(c, n, v);
};

function setTrackSelect(c, v) {
    var n = 51;
    if (c == 9) { c = 1; n = 80; };
    localNote(c, n, v);
};

function setTrackControl(c, n, crossf, onoff) {
    if (n == 66) { v = crossf; } else { v = onoff; };
    localNote(c, n, v);
};

function setButtonLed(n, v) {
    if (n == 0) { return; };                // No button selected
    var c = 1;
    localNote(c, n, v);
};

function localPad(n, v, mode, secondary) {  // Clip and Scene Pads, with one or two colors
    if (mode > 0 && secondary > 0) {
        localNote(1, n, v);
        v = secondary;
    };
    localNote(mode + 1, n, v);              // Mode 0-15 is sent on Channel 1-16
};

function localNote(c, n, v) {
    rememberLight(c, n, v);
    if (v > 0) {
        local.sendNoteOn(c, n, v);
    } else {
        local.sendNoteOff(c, n);
    };
};

// HELPERS ///////////////////////////////////

function setControl(control, value) {       // Ignore Messages without a matching Control
    if (control.name != null) { control.set(value); };
};

function getLight(c, n) {
    if (n == 40) { return null; };          // Clear and reset triggers
    return isTrackNote(n) ? noteArr[n][c][1] : noteArr[n][1];
};

function isPad(n) {                         // Clip and scene pads
    return (n <= 39) || (n >= 82 && n <= 86);
};

function isTrackNote(n) {                   // One note on channels 1-8
    return (n >= 48 && n <= 52) || (n == 66);
};

function isToggle(n) {                      // Buttons that toggle in Generic Mode
    return (n >= 48 && n <= 50) || (n >= 58 && n <= 61) || (n >= 87 && n <= 89);
};

function parseNoteControl(arr, value) {
    for (var i = 0; i < arr.length; i++) {
        var controlType = arr[i];                               // Find Note
        for (j = 0; j < controlType.length; j++) {              // Find Control
            if (controlType[j] == value) { return [i, j]; };
            var thirdLevel = controlType[j];
            for (k = 0; k < thirdLevel.length; k++) {           // Find Value if Track Control
                if (thirdLevel[k] == value) { return [i, j]; };
            };
        };
    };
};

function constructSceneLaunch(name, descPress, descLight, descSecondary, descMode) {
    local.values.pads.sceneLaunch.press.addBoolParameter(name, descPress, false);
    local.values.pads.sceneLaunch.light.addIntParameter(name, descLight, 0, 0, 127);
    local.values.pads.sceneLaunch.secondaryLight.addIntParameter(name, descSecondary, 0, 0, 127);
    local.values.pads.sceneLaunch.mode.addEnumParameter(name, descMode,
        "Primary Colour", 0,
        "Secondary Colour - Oneshot 1/24", 1,
        "Secondary Colour - Oneshot 1/16", 2,
        "Secondary Colour - Oneshot 1/8", 3,
        "Secondary Colour - Oneshot 1/4", 4,
        "Secondary Colour - Oneshot 1/2", 5,
        "Secondary Colour - Pulsing 1/24", 6,
        "Secondary Colour - Pulsing 1/16", 7,
        "Secondary Colour - Pulsing 1/8", 8,
        "Secondary Colour - Pulsing 1/4", 9,
        "Secondary Colour - Pulsing 1/2", 10,
        "Secondary Colour - Blinking 1/24", 11,
        "Secondary Colour - Blinking 1/16", 12,
        "Secondary Colour - Blinking 1/8", 13,
        "Secondary Colour - Blinking 1/4", 14,
        "Secondary Colour - Blinking 1/2", 15
    );
};

function constructClipLaunch(name, descPress, descLight, descSecondary, descMode) {
    local.values.pads.clipLaunch.press.addBoolParameter(name, descPress, false);
    local.values.pads.clipLaunch.light.addIntParameter(name, descLight, 0, 0, 127);
    local.values.pads.clipLaunch.secondaryLight.addIntParameter(name, descSecondary, 0, 0, 127);
    local.values.pads.clipLaunch.mode.addEnumParameter(name, descMode,
        "Primary Colour", 0,
        "Secondary Colour - Oneshot 1/24", 1,
        "Secondary Colour - Oneshot 1/16", 2,
        "Secondary Colour - Oneshot 1/8", 3,
        "Secondary Colour - Oneshot 1/4", 4,
        "Secondary Colour - Oneshot 1/2", 5,
        "Secondary Colour - Pulsing 1/24", 6,
        "Secondary Colour - Pulsing 1/16", 7,
        "Secondary Colour - Pulsing 1/8", 8,
        "Secondary Colour - Pulsing 1/4", 9,
        "Secondary Colour - Pulsing 1/2", 10,
        "Secondary Colour - Blinking 1/24", 11,
        "Secondary Colour - Blinking 1/16", 12,
        "Secondary Colour - Blinking 1/8", 13,
        "Secondary Colour - Blinking 1/4", 14,
        "Secondary Colour - Blinking 1/2", 15
    );
};

/////////////////////////////////////// FIN //

