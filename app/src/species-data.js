/**
 * species-data.js - Pokemon Emerald ACE Species Database
 * 
 * Responsibilities:
 * - Defines species IDs for each language/type combination
 * - Specifies target slot locations for ACE and bootstrap
 * - Documents slot conflicts and constraints
 * 
 * Design Pattern: Data Module
 * - Pure data with accessor functions
 * - No side effects, stateless
 * 
 * Reference: info/creating_codes.md, info/ace.md
 * Species IDs sourced from E-Sh4rk's ACE documentation
 */

/**
 * Species categories:
 * - arm-stable: Can directly view summary without crashing
 * - arm-metastable: Must scroll from another Pokemon's summary
 * - thumb: Executes Thumb instructions, requires bootstrap for ARM codes
 */

const SPECIES_DATA = {
    english: {
        name: 'English',
        // ARM stable species - direct summary access
        armStable: {
            speciesId: 0x410E,
            available: true,
            constraints: ['Keep Box 12 Slots 9-10 empty']
        },
        // ARM metastable species - not available for English
        armMetastable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        // Thumb metastable species - requires bootstrap
        thumb: {
            speciesId: 0x45BB,
            available: true,
            constraints: ['Requires Thumb->ARM bootstrap']
        }
    },

    german: {
        name: 'German',
        armStable: {
            speciesId: 0x4130,
            available: true,
            constraints: []
        },
        armMetastable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        thumb: {
            speciesId: 0x44F1,
            available: true,
            constraints: ['Requires Thumb->ARM bootstrap']
        }
    },

    italian: {
        name: 'Italian',
        armStable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        armMetastable: {
            speciesId: 0x415E,
            available: true,
            constraints: ['Must scroll from another Pokemon summary']
        },
        thumb: {
            speciesId: 0x45B7,
            available: true,
            constraints: ['Requires Thumb->ARM bootstrap']
        }
    },

    spanish: {
        name: 'Spanish',
        armStable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        armMetastable: {
            speciesId: 0x0599,
            available: true,
            constraints: ['Very slow execution (4+ seconds)', 'Must scroll from another Pokemon summary']
        },
        thumb: {
            speciesId: 0x45DB,
            available: true,
            constraints: ['Requires Thumb->ARM bootstrap']
        }
    },

    french: {
        name: 'French',
        armStable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        armMetastable: {
            speciesId: null,
            available: false,
            constraints: []
        },
        // French ONLY has Thumb species - bootstrap is mandatory
        thumb: {
            speciesId: 0x40ED,
            available: true,
            constraints: ['Only option for French', 'Requires Thumb->ARM bootstrap']
        }
    }
};

/**
 * Target slot definitions for Pokemon placement
 * Slots use 0-indexed values internally, matching 1-indexed game display
 */
const TARGET_SLOTS = {
    // Primary ACE species placement: Box 10, Slot 19 (1-indexed) = slot 18 (0-indexed)
    // This is Row 4, Column 1 in the box grid
    aceSpecies: {
        box: 10,
        slot: 18,      // 0-indexed (game shows as slot 19)
        absoluteSlot: 288,  // (10-1) * 30 + 18 = 288
        description: 'Box 10 Slot 19 (Row 4, Column 1)'
    },

    // Thumb->ARM bootstrap placement: Box 12, Slot 4 (1-indexed) = slot 3 (0-indexed)
    bootstrap: {
        box: 12,
        slot: 3,       // 0-indexed (game shows as slot 4)
        absoluteSlot: 333,  // (12-1) * 30 + 3 = 333
        description: 'Box 12 Slot 4'
    },

    // Fortified bootstrap placement: Box 12, Slot 7 (1-indexed) = slot 6 (0-indexed)
    bootstrapFortified: {
        box: 12,
        slot: 6,       // 0-indexed (game shows as slot 7)
        absoluteSlot: 336,  // (12-1) * 30 + 6 = 336
        description: 'Box 12 Slot 7 (Fortified)'
    },

    // Slots that must be empty for English 0x410E species
    englishConflictSlots: [
        { box: 12, slot: 8, description: 'Box 12 Slot 9' },   // 0-indexed
        { box: 12, slot: 9, description: 'Box 12 Slot 10' }   // 0-indexed
    ]
};

/**
 * Bootstrap Pokemon data
 * Contains the bx r15 instruction (0x4778) to switch Thumb->ARM
 */
const BOOTSTRAP_DATA = {
    // Thumb instruction: bx r15 (branch to ARM mode)
    bxR15Instruction: 0x4778,

    // Bootstrap appears as Bad Egg in-game
    flagsBadEgg: 0x01,  // isBadEgg flag at offset 0x13

    // Personality value containing the bx instruction
    // Stored at offset 0x00 of Pokemon structure
    personalityWithBx: 0x47780000
};

/**
 * Pokemon Emerald save file structure constants
 */
const SAVE_STRUCTURE = {
    // Save file total size
    saveFileSize: 131072,  // 128 KB

    // Two save slots (A and B)
    saveSlotA: 0x0000,
    saveSlotB: 0xE000,

    // Each save slot has 14 sections
    sectionsPerSlot: 14,

    // Section size (including header and checksum)
    sectionSize: 4096,  // 0x1000 bytes

    // Section data size (excluding header)
    sectionDataSize: 3968,  // 0xF80 bytes

    // PC Box data spans sections 5-13 (9 sections)
    pcBoxSectionStart: 5,
    pcBoxSectionEnd: 13,

    // Box Pokemon size
    boxPokemonSize: 80,

    // Slots per box
    slotsPerBox: 30,

    // Total boxes
    totalBoxes: 14,

    // Section header offsets
    sectionIdOffset: 0xFF4,      // Section ID (2 bytes)
    checksumOffset: 0xFF6,       // Checksum (2 bytes)
    signatureOffset: 0xFF8,      // Signature (4 bytes)
    saveIndexOffset: 0xFFC       // Save index (4 bytes)
};

/**
 * Pokemon structure offsets (80 bytes for box Pokemon)
 */
const POKEMON_STRUCTURE = {
    personality: 0x00,      // 4 bytes - Personality value
    otId: 0x04,             // 4 bytes - Original Trainer ID
    nickname: 0x08,         // 10 bytes - Pokemon nickname
    language: 0x12,         // 1 byte - Language code
    flags: 0x13,            // 1 byte - Flags (bit 1 = hasSpecies)
    otName: 0x14,           // 7 bytes - OT name
    markings: 0x1B,         // 1 byte - Box markings
    checksum: 0x1C,         // 2 bytes - Data checksum
    padding: 0x1E,          // 2 bytes - Padding
    encryptedData: 0x20,    // 48 bytes - Encrypted substructures (4 x 12 bytes)

    // Total size
    totalSize: 80,

    // Flag bits
    flagIsBadEgg: 0x01,
    flagHasSpecies: 0x02,
    flagIsEgg: 0x04,

    // Substructure order based on personality % 24
    // G=Growth, A=Attacks, E=EVs/Condition, M=Misc
    substructureOrder: [
        'GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA',  // 0-5
        'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG',  // 6-11
        'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG',  // 12-17
        'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG'   // 18-23
    ]
};

/**
 * Language codes used in Pokemon data
 */
const LANGUAGE_CODES = {
    japanese: 0x01,
    english: 0x02,
    french: 0x03,
    italian: 0x04,
    german: 0x05,
    spanish: 0x07
};

// -----------------------------------------------------------------------------
// Accessor Functions
// -----------------------------------------------------------------------------

/**
 * Gets species information for a specific language.
 * @param {string} language - Language key (english, german, etc.)
 * @returns {Object|null} Species data for language or null if not found
 */
function getLanguageInfo(language) {
    const langKey = language.toLowerCase();
    if (!SPECIES_DATA[langKey]) {
        return null;
    }

    const data = SPECIES_DATA[langKey];

    // Build list of available species types
    const availableTypes = [];
    if (data.armStable.available) {
        availableTypes.push({
            type: 'arm-stable',
            name: 'ARM Stable',
            speciesId: data.armStable.speciesId,
            constraints: data.armStable.constraints
        });
    }
    if (data.armMetastable.available) {
        availableTypes.push({
            type: 'arm-metastable',
            name: 'ARM Metastable',
            speciesId: data.armMetastable.speciesId,
            constraints: data.armMetastable.constraints
        });
    }
    if (data.thumb.available) {
        availableTypes.push({
            type: 'thumb',
            name: 'Thumb (+ Bootstrap)',
            speciesId: data.thumb.speciesId,
            constraints: data.thumb.constraints
        });
    }

    return {
        name: data.name,
        availableTypes: availableTypes,
        languageCode: LANGUAGE_CODES[langKey] || 0x02
    };
}

/**
 * Gets species ID for a specific language and type.
 * @param {string} language - Language key
 * @param {string} speciesType - Type: 'arm-stable', 'arm-metastable', 'thumb'
 * @returns {number|null} Species ID or null if not available
 */
function getSpeciesId(language, speciesType) {
    const langKey = language.toLowerCase();
    const data = SPECIES_DATA[langKey];

    if (!data) return null;

    switch (speciesType) {
        case 'arm-stable':
            return data.armStable.available ? data.armStable.speciesId : null;
        case 'arm-metastable':
            return data.armMetastable.available ? data.armMetastable.speciesId : null;
        case 'thumb':
            return data.thumb.available ? data.thumb.speciesId : null;
        default:
            return null;
    }
}

/**
 * Gets target slot information.
 * @param {string} slotType - 'aceSpecies', 'bootstrap', 'bootstrapFortified'
 * @returns {Object} Slot information
 */
function getTargetSlot(slotType) {
    return TARGET_SLOTS[slotType] || null;
}

/**
 * Gets list of all supported languages.
 * @returns {Array<Object>} Array of {key, name} objects
 */
function getSupportedLanguages() {
    return Object.keys(SPECIES_DATA).map(key => ({
        key: key,
        name: SPECIES_DATA[key].name
    }));
}

/**
 * Checks if bootstrap is required for given language/type.
 * @param {string} language - Language key
 * @param {string} speciesType - Species type
 * @returns {boolean} True if bootstrap required
 */
function requiresBootstrap(language, speciesType) {
    return speciesType === 'thumb';
}

/**
 * ACE Code Database
 * Contains box name patterns for various ACE codes
 * 
 * Each code entry specifies:
 * - id: Unique identifier
 * - name: Display name
 * - description: Brief explanation
 * - languages: Array of supported language keys, or 'all' for universal
 * - boxes: Array of 14 box name strings (null = unchanged)
 * 
 * Reference: info/ace.md for source code and documentation
 */
const ACE_CODES = {
    // Exit code only - safe return without side effects
    exitOnly: {
        id: 'exitOnly',
        name: 'Exit Only',
        description: 'Safe exit only, no side effects. Box 7 = "!n"',
        languages: 'all',
        boxes: [
            null, null, null, null, null, null,
            '!n',       // Box 7 - Exit instruction
            null, null, null, null, null, null, null
        ]
    },

    // Get all badges
    getAllBadges: {
        id: 'getAllBadges',
        name: 'Get All Badges',
        description: 'Unlocks all 8 gym badges',
        languages: 'all',
        boxes: [
            '–BUn/Hgm', // Box 1  (using / for new emulators)
            '?.oPFRm',  // Box 2
            'EEPF?l',   // Box 3
            'E/HQm',    // Box 4  (using / for new emulators)
            'E',        // Box 5
            'RToDYJm?', // Box 6
            '?n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Unlock Southern Island (Eon Ticket event)
    unlockSouthernIsland: {
        id: 'unlockSouthernIsland',
        name: 'Unlock Southern Island',
        description: 'Enables Eon Ticket event for Latias/Latios',
        languages: 'all',
        boxes: [
            '–BUn♀xQm', // Box 1 (using ♀ for new emulators)
            'RToDYJm?', // Box 2
            '?n',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Duplicate PC items
    duplicatePCItems: {
        id: 'duplicatePCItems',
        name: 'Duplicate PC Items',
        description: 'Duplicates all items in your PC storage',
        languages: 'all',
        boxes: [
            '3A.o FJu', // Box 1
            'R.oC?Un',  // Box 2
            'EEF2/n',   // Box 3
            'E♀IPm',    // Box 4 (using ♀ for new emulators)
            'XDgn FZ8', // Box 5
            'RTYDYJW?', // Box 6
            '?X',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Get all TMs and HMs
    getAllTMsHMs: {
        id: 'getAllTMsHMs',
        name: 'Get All TMs/HMs',
        description: 'Gives you all TMs and HMs',
        languages: 'all',
        boxes: [
            'ABUn FJu', // Box 1
            'U.o7Uhn',  // Box 2
            ' qF\'An',  // Box 3
            'A FRn',    // Box 4
            'AIQmC2gm', // Box 5 (C for new emulators)
            'AAAN9/n',  // Box 6
            'AAC2Qm',   // Box 7 (C for new emulators)
            'AJ0Rn',    // Box 8
            'z fn FZO', // Box 9
            'RjoDYJm?', // Box 10
            'Bn',       // Box 11 - Exit
            null, null, null
        ]
    },

    // Make Hoenn Starters reappear
    hoennStarters: {
        id: 'hoennStarters',
        name: 'Hoenn Starters Reappear',
        description: 'Makes Hoenn starters available again in Birch\'s lab',
        languages: 'all',
        boxes: [
            '–BUnf…Qn', // Box 1 (f for new emulators)
            'EEEBJgm',  // Box 2
            'EEmPRo',   // Box 3
            'EBJQm',    // Box 4
            'E',        // Box 5
            'RToDYJm?', // Box 6
            '?n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Make Johto Starters appear
    johtoStarters: {
        id: 'johtoStarters',
        name: 'Johto Starters Appear',
        description: 'Makes Johto starters available after completing Hoenn dex',
        languages: 'all',
        boxes: [
            '.BUnn…!n', // Box 1
            'G.opGRn',  // Box 2
            'EEBFQm',   // Box 3 (B for new emulators)
            'E',        // Box 4
            'E',        // Box 5
            'RToDYJm?', // Box 6
            '?n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Reactivate move tutors and legendaries
    reactivateTutors: {
        id: 'reactivateTutors',
        name: 'Reactivate Move Tutors',
        description: 'Reactivates all move tutors and non-event static legendaries',
        languages: 'all',
        boxes: [
            '–BUnB…Qn', // Box 1 (B for new emulators)
            '3moDFgm',  // Box 2
            'EEvFRm',   // Box 3
            'EDFQm',    // Box 4
            'E',        // Box 5
            'RToDYJm?', // Box 6
            '?n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Complete the Pokedex
    completePokedex: {
        id: 'completePokedex',
        name: 'Complete Pokedex',
        description: 'Marks all Pokemon as seen and caught in Pokedex',
        languages: 'all',
        boxes: [
            'WBUn3…Qn', // Box 1 (3 for new emulators)
            'F.o FJu',  // Box 2
            'EER Rn',   // Box 3
            'E …An',    // Box 4
            'G–!nQFQq', // Box 5
            'FQqNSPq',  // Box 6
            'EEw.9n',   // Box 7
            'E2JPq',    // Box 8
            '  Vn FZO', // Box 9
            'RToDYJm?', // Box 10
            '?n',       // Box 11 - Exit
            null, null, null
        ]
    },

    // Get 31 perfect Pokeblocks
    perfectPokeblocks: {
        id: 'perfectPokeblocks',
        name: 'Get Perfect Pokeblocks',
        description: 'Fills your case with 31 perfect Pokeblocks',
        languages: 'all',
        boxes: [
            '/RUn FJu', // Box 1
            ' .oFGBn',  // Box 2
            'AA FBnFB', // Box 3
            'oJ…Rq',    // Box 4 (J for new emulators)
            '  Vn FZ8', // Box 5
            'RToDYJm?', // Box 6
            '?n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Nickname Pokemon Box 1 Slot 1 - English
    nicknameB1S1_EN: {
        id: 'nicknameB1S1_EN',
        name: 'Nickname Box 1 Slot 1',
        description: 'Opens nickname screen for Pokemon in Box 1 Slot 1',
        languages: ['english'],
        boxes: [
            'rPDnVSBn', // Box 1
            'BToj Bn2', // Box 2
            'An',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Nickname Pokemon Box 1 Slot 1 - French
    nicknameB1S1_FR: {
        id: 'nicknameB1S1_FR',
        name: 'Nickname Box 1 Slot 1',
        description: 'Opens nickname screen for Pokemon in Box 1 Slot 1',
        languages: ['french'],
        boxes: [
            'uPDnGFBn', // Box 1
            'BTo4 Bn2', // Box 2
            'An',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Nickname Pokemon Box 1 Slot 1 - Italian
    nicknameB1S1_IT: {
        id: 'nicknameB1S1_IT',
        name: 'Nickname Box 1 Slot 1',
        description: 'Opens nickname screen for Pokemon in Box 1 Slot 1',
        languages: ['italian'],
        boxes: [
            'rPDnHSBn', // Box 1
            'BTo… Bn2', // Box 2
            'An',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Nickname Pokemon Box 1 Slot 1 - German
    nicknameB1S1_DE: {
        id: 'nicknameB1S1_DE',
        name: 'Nickname Box 1 Slot 1',
        description: 'Opens nickname screen for Pokemon in Box 1 Slot 1',
        languages: ['german'],
        boxes: [
            'uPDn2FBn', // Box 1
            'BTo2 Bn2', // Box 2
            'An',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Nickname Pokemon Box 1 Slot 1 - Spanish
    nicknameB1S1_ES: {
        id: 'nicknameB1S1_ES',
        name: 'Nickname Box 1 Slot 1',
        description: 'Opens nickname screen for Pokemon in Box 1 Slot 1',
        languages: ['spanish'],
        boxes: [
            'rPDnHSBn', // Box 1
            'BTo/ Bn2', // Box 2
            'An',       // Box 3 - Exit
            null, null, null, null, null, null, null, null, null, null, null
        ]
    },

    // Make Pokemon Shiny - English/French
    makeShiny_ENFR: {
        id: 'makeShiny_ENFR',
        name: 'Make Pokemon Shiny',
        description: 'Makes Pokemon in Box 10 Slot 19 shiny. Requires BIOS.',
        languages: ['english', 'french'],
        boxes: [
            '5.Unh09n', // Box 1 (h for new emulators)
            'SDnTz.s',  // Box 2
            'AA  /n',   // Box 3
            'AEQBn',    // Box 4
            'EQBn5FBn', // Box 5 (5 for EN/FR)
            'E.o mEn3', // Box 6
            'QoTzCs',   // Box 7
            'A  Pn',    // Box 8
            'TD/sTB9s', // Box 9
            'E.oDYJm3', // Box 10
            'Qo',       // Box 11 - Exit
            null, null, null
        ]
    },

    // Make Pokemon Shiny - Italian/German
    makeShiny_ITDE: {
        id: 'makeShiny_ITDE',
        name: 'Make Pokemon Shiny',
        description: 'Makes Pokemon in Box 10 Slot 19 shiny. Requires BIOS.',
        languages: ['italian', 'german'],
        boxes: [
            '5.Unh09n', // Box 1 (h for new emulators)
            'SDnTz.s',  // Box 2
            'AA  /n',   // Box 3
            'AEQBn',    // Box 4
            'EQBn9FBn', // Box 5 (9 for IT/DE)
            'E.o mEn3', // Box 6
            'QoTzCs',   // Box 7
            'A  Pn',    // Box 8
            'TD/sTB9s', // Box 9
            'E.oDYJm3', // Box 10
            'Qo',       // Box 11 - Exit
            null, null, null
        ]
    },

    // Make Pokemon Shiny - Spanish
    makeShiny_ES: {
        id: 'makeShiny_ES',
        name: 'Make Pokemon Shiny',
        description: 'Makes Pokemon in Box 10 Slot 19 shiny. Requires BIOS.',
        languages: ['spanish'],
        boxes: [
            '5.Unh09n', // Box 1 (h for new emulators)
            'SDnTz.s',  // Box 2
            'AA  /n',   // Box 3
            'AEQBn',    // Box 4
            'EQBn1FBn', // Box 5 (1 for ES)
            'E.o mEn3', // Box 6
            'QoTzCs',   // Box 7
            'A  Pn',    // Box 8
            'TD/sTB9s', // Box 9
            'E.oDYJm3', // Box 10
            'Qo',       // Box 11 - Exit
            null, null, null
        ]
    },

    // Birth Island (Mystery Gift) - English
    birthIsland_EN: {
        id: 'birthIsland_EN',
        name: 'Unlock Birth Island',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['english'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'U–n0NBn',  // Box 2 (0 = zero)
            'AAqORn',   // Box 3 (capital O)
            'AfRRn',    // Box 4
            '3FRn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Birth Island (Mystery Gift) - French
    birthIsland_FR: {
        id: 'birthIsland_FR',
        name: 'Unlock Birth Island',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['french'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'U–nzOBn',  // Box 2 (capital O)
            'AA?OBn',   // Box 3 (capital O)
            'A3RBn',    // Box 4
            'aFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Birth Island (Mystery Gift) - Italian
    birthIsland_IT: {
        id: 'birthIsland_IT',
        name: 'Unlock Birth Island',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['italian'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'U–nzOBn',  // Box 2 (capital O)
            'AA?OBn',   // Box 3 (capital O)
            'A.SBn',    // Box 4
            'MFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Birth Island (Mystery Gift) - German
    birthIsland_DE: {
        id: 'birthIsland_DE',
        name: 'Unlock Birth Island',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['german'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'U–nüOBn',  // Box 2 (capital O, ü = German umlaut)
            'AA8OBn',   // Box 3 (capital O)
            'AeSBn',    // Box 4
            'ZFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Birth Island (Mystery Gift) - Spanish
    birthIsland_ES: {
        id: 'birthIsland_ES',
        name: 'Unlock Birth Island',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['spanish'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'U–nzOBn',  // Box 2 (capital O)
            'AA–OBn',   // Box 3 (capital O)
            'A–TBn',    // Box 4
            'FHBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Navel Rock (Mystery Gift) - English
    navelRock_EN: {
        id: 'navelRock_EN',
        name: 'Unlock Navel Rock',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['english'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'AAAzODn',  // Box 2 (capital O)
            'AA.OBn',   // Box 3 (capital O)
            'A9SBn',    // Box 4
            '3FBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Navel Rock (Mystery Gift) - French
    navelRock_FR: {
        id: 'navelRock_FR',
        name: 'Unlock Navel Rock',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['french'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'AAAzODn',  // Box 2 (capital O)
            'AA–OBn',   // Box 3 (capital O)
            'A6SBn',    // Box 4
            'MFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Navel Rock (Mystery Gift) - Italian
    navelRock_IT: {
        id: 'navelRock_IT',
        name: 'Unlock Navel Rock',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['italian'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'AAAzODn',  // Box 2 (capital O)
            'AA?OBn',   // Box 3 (capital O)
            'AJSBn',    // Box 4
            'EFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Navel Rock (Mystery Gift) - German
    navelRock_DE: {
        id: 'navelRock_DE',
        name: 'Unlock Navel Rock',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['german'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'AAAGIDn',  // Box 2
            'AArMRn',   // Box 3
            'AIURn',    // Box 4
            ' N!q',     // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Navel Rock (Mystery Gift) - Spanish
    navelRock_ES: {
        id: 'navelRock_ES',
        name: 'Unlock Navel Rock',
        description: 'Execute in Mauville Pokecenter, talk to NPC top-left',
        languages: ['spanish'],
        boxes: [
            'BBUn/…Qn', // Box 1
            'AAAzODn',  // Box 2 (capital O)
            'AA!OBn',   // Box 3 (capital O)
            'AVRBn',    // Box 4
            'OFBn N!q', // Box 5
            'RToDYJm?', // Box 6
            'Bn',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Metastable ARM Species - Italian
    createMetastableArm_IT: {
        id: 'createMetastableArm_IT',
        name: 'Create ARM Species',
        description: 'Creates 0x415E in Box 10 Slot 19. Also unlocks Eon Ticket.',
        languages: ['italian'],
        boxes: [
            'p.UnPTDn', // Box 1
            ' Rn–BUnP', // Box 2 (P for new emulators)
            '9q/wQmBR', // Box 3 (/ for new emulators)
            'o7URn',    // Box 4
            '/FPmDFPm', // Box 5
            'BToDYJm2', // Box 6
            '!n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    },

    // Metastable ARM Species - Spanish
    createMetastableArm_ES: {
        id: 'createMetastableArm_ES',
        name: 'Create ARM Species',
        description: 'Creates 0x0599 in Box 10 Slot 19. Also unlocks Eon Ticket.',
        languages: ['spanish'],
        boxes: [
            'p.UnPTDn', // Box 1
            ' Rn–BknP', // Box 2 (P for new emulators)
            '9q/wQm',   // Box 3 (/ for new emulators)
            'AHU.o',    // Box 4
            '3UBn/FPm', // Box 5
            'BToDFPm2', // Box 6
            '!n',       // Box 7 - Exit
            null, null, null, null, null, null, null
        ]
    }
};

/**
 * Gets list of ACE codes available for a specific language
 * @param {string} language - Language key (english, german, etc.)
 * @returns {Array} Array of code objects available for the language
 */
function getAceCodesForLanguage(language) {
    const langKey = language.toLowerCase();
    const codes = [];

    for (const [key, code] of Object.entries(ACE_CODES)) {
        if (code.languages === 'all' ||
            (Array.isArray(code.languages) && code.languages.includes(langKey))) {
            codes.push({
                id: code.id,
                name: code.name,
                description: code.description
            });
        }
    }

    return codes;
}

/**
 * Gets a specific ACE code by ID
 * @param {string} codeId - The code identifier
 * @returns {Object|null} The code data or null if not found
 */
function getAceCode(codeId) {
    return ACE_CODES[codeId] || null;
}

/**
 * Exit code box names - Legacy compatibility alias
 * @deprecated Use ACE_CODES.exitOnly instead
 */
const EXIT_CODE_BOX_NAMES = {
    minimal: {
        boxes: ACE_CODES.exitOnly.boxes,
        description: ACE_CODES.exitOnly.description
    }
};

/**
 * Character encoding map for Gen 3 box names
 * Maps ASCII characters to GBA character codes
 */
const BOX_NAME_CHAR_MAP = {
    ' ': 0x00,
    '!': 0xAB,
    '?': 0xAC,
    '.': 0xAD,
    '-': 0xAE,
    '–': 0xAE,  // En-dash maps to hyphen
    '/': 0xBA,
    ',': 0xB8,
    '\'': 0xB4, // Apostrophe
    '…': 0xB0,  // Ellipsis
    '♂': 0xB5,
    '♀': 0xB6,
    '$': 0xB7,
    '@': 0xB2,
    '#': 0xB3,
    '%': 0xB1,
    '0': 0xA1, '1': 0xA2, '2': 0xA3, '3': 0xA4, '4': 0xA5,
    '5': 0xA6, '6': 0xA7, '7': 0xA8, '8': 0xA9, '9': 0xAA,
    'A': 0xBB, 'B': 0xBC, 'C': 0xBD, 'D': 0xBE, 'E': 0xBF,
    'F': 0xC0, 'G': 0xC1, 'H': 0xC2, 'I': 0xC3, 'J': 0xC4,
    'K': 0xC5, 'L': 0xC6, 'M': 0xC7, 'N': 0xC8, 'O': 0xC9,
    'P': 0xCA, 'Q': 0xCB, 'R': 0xCC, 'S': 0xCD, 'T': 0xCE,
    'U': 0xCF, 'V': 0xD0, 'W': 0xD1, 'X': 0xD2, 'Y': 0xD3,
    'Z': 0xD4,
    'a': 0xD5, 'b': 0xD6, 'c': 0xD7, 'd': 0xD8, 'e': 0xD9,
    'f': 0xDA, 'g': 0xDB, 'h': 0xDC, 'i': 0xDD, 'j': 0xDE,
    'k': 0xDF, 'l': 0xE0, 'm': 0xE1, 'n': 0xE2, 'o': 0xE3,
    'p': 0xE4, 'q': 0xE5, 'r': 0xE6, 's': 0xE7, 't': 0xE8,
    'u': 0xE9, 'v': 0xEA, 'w': 0xEB, 'x': 0xEC, 'y': 0xED,
    'z': 0xEE,
    // German special characters
    'Ä': 0x00, 'Ö': 0x00, 'Ü': 0x00,  // Placeholders - need correct codes
    'ä': 0x00, 'ö': 0x00, 'ü': 0x00,
    '_': 0x00   // Underscore = space
};

/**
 * Encodes a box name string to GBA format
 * @param {string} name - Box name (max 8 characters)
 * @returns {Buffer} 9-byte buffer (8 chars + 0xFF terminator)
 */
function encodeBoxName(name) {
    const buffer = Buffer.alloc(9, 0xFF);  // 8 chars + terminator

    if (!name) return buffer;

    const len = Math.min(name.length, 8);
    for (let i = 0; i < len; i++) {
        const char = name[i];
        const code = BOX_NAME_CHAR_MAP[char];
        if (code !== undefined) {
            buffer[i] = code;
        } else {
            buffer[i] = 0x00;  // Unknown char = space
        }
    }

    // Ensure terminator
    buffer[len < 8 ? len : 8] = 0xFF;

    return buffer;
}

/**
 * Gets exit code box names for writing to save
 * @param {string} codeType - Type of exit code ('minimal')
 * @returns {Object} Exit code data with boxes array
 */
function getExitCode(codeType = 'minimal') {
    return EXIT_CODE_BOX_NAMES[codeType] || EXIT_CODE_BOX_NAMES.minimal;
}

// -----------------------------------------------------------------------------
// Module Exports
// -----------------------------------------------------------------------------

module.exports = {
    SPECIES_DATA,
    TARGET_SLOTS,
    BOOTSTRAP_DATA,
    SAVE_STRUCTURE,
    POKEMON_STRUCTURE,
    LANGUAGE_CODES,
    ACE_CODES,
    EXIT_CODE_BOX_NAMES,
    BOX_NAME_CHAR_MAP,
    getLanguageInfo,
    getSpeciesId,
    getTargetSlot,
    getSupportedLanguages,
    requiresBootstrap,
    getAceCodesForLanguage,
    getAceCode,
    encodeBoxName,
    getExitCode
};
