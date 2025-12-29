# Emerald ACE Generator

A desktop application for generating stable ACE (Arbitrary Code Execution) species and Thumb-ARM bootstrap for Pokemon Emerald save files.

**Tested on:** mGBA emulator with Pokemon Emerald (USA, Europe) English version.

## Web Version

**[Try it online!](https://houssemamor.github.io/emerald-ace-generator/)** - No installation required!

The web version runs entirely in your browser and supports:
- Loading and patching save files
- Basic ACE codes (Exit Code, Expanded Box Names, Certificate Exit)
- Instant download of patched saves

## Features

- **Save File Parsing** - Reads and validates Pokemon Emerald save files (128KB, supports RTC suffix)
- **Trainer Card Display** - Shows trainer name, TID, SID, gender, and playtime
- **Party Visualizer** - Displays current party Pokemon with species information
- **PC Box Visualizer** - Interactive view of all 14 PC boxes with slot highlighting
- **Multi-Language Support** - English, German, French, Italian, and Spanish
- **Species Generation**
  - ARM Stable species (English, German)
  - ARM Metastable species (Italian, Spanish)
  - Thumb Metastable species (all languages)
  - Thumb-to-ARM Bootstrap generation
- **ACE Code Library** - 27+ pre-built ACE codes including:
  - Exit codes (safe return to game)
  - Badge manipulation
  - Item generation (Master Balls, Rare Candies, etc.)
  - Pokemon manipulation (shiny, nature, IVs)
  - Event flags (Mystery Gift, Eon Ticket)
  - And more
- **Box Names Only Mode** - Write ACE codes without regenerating species
- **Dark Mode UI** - Modern dark theme interface

## Installation

### Prerequisites

- Node.js 18+ 
- npm

### Setup

```bash
cd app
npm install
npm start
```

## Usage

1. **Load Save File** - Click "Browse" to select your Pokemon Emerald .sav file
2. **Select Language** - Choose your game's language version
3. **Choose Species Type** - Select ARM Stable, ARM Metastable, or Thumb based on availability
4. **Select ACE Code** - Pick a code from the dropdown (Exit Only recommended for first setup)
5. **Generate** - Click "Generate ACE Species" to create the modified save

### Important Notes

- **ACE Species Location**: Box 10, Slot 19 (Row 4, Column 1)
- **Bootstrap Location**: Box 12, Slot 4
- **Always select an ACE code** - Without one, viewing the ACE Pokemon's summary will freeze the game
- Keep required slots empty before generation (varies by language/species type)

## Target Slots

| Purpose | Location | Notes |
|---------|----------|-------|
| ACE Species | Box 10, Slot 19 | Primary ACE trigger Pokemon |
| Bootstrap | Box 12, Slot 4 | Required for Thumb species |
| English Conflict | Box 12, Slots 9-10 | Must be empty for English ARM stable |

## How It Works

The application generates specially crafted "glitch Pokemon" with specific species IDs that, when their summary is viewed, cause the game to execute code stored in the PC box names. The box names are encoded with ARM assembly instructions that perform various game modifications.

### Species IDs by Language

| Language | ARM Stable | ARM Metastable | Thumb |
|----------|------------|----------------|-------|
| English | 0x410E | - | 0x45BB |
| German | 0x4130 | - | 0x44F1 |
| French | - | - | 0x40ED |
| Italian | - | 0x415E | 0x45B7 |
| Spanish | - | 0x0599 | 0x45DB |

## Project Structure

```
app/
├── main.js              # Electron main process
├── preload.js           # Context bridge (secure IPC)
├── index.html           # UI layout and styling
├── renderer.js          # Frontend logic
└── src/
    ├── save-parser.js       # Save file parsing
    ├── pokemon-generator.js # Pokemon data generation
    ├── species-data.js      # Species IDs and ACE codes
    └── checksum.js          # Section checksum utilities

web/
└── index.html           # Standalone web version (GitHub Pages)
```

## Credits

This project builds upon the extensive research and work of the Pokemon ACE community:

- **[E-Sh4rk](https://e-sh4rk.github.io/CodeGenerator)** - Creator of the Code Generator tool and comprehensive ACE tutorials for Pokemon 3rd generation games
- **Sleipnir17** - Created an extensive list of ACE codes for Pokemon Emerald; many short codes in this project are based on their assembly work
- **(poke)merrp** - Discovered practical ACE (0x615/0x611), created Pokemon Emerald TASes, and authored the original Thumb-to-ARM bootstrap
- **rileyk64** - Created extensive documentation of Pokemon species, animation pointers, and related data
- **it_is_final** - Discovered the PC exit code for English and documented the 0x410E stable species
- **Adrichu00, Theocatic** - Community contributors who helped with various improvements (Adrichu00 assisted with the first short exit code)
- **MankeyMite, Papa Jefe** - Created accessible tutorials for ACE beginners
- **[pret](https://github.com/pret/pokeemerald)** - Maintains the comprehensive Pokemon Emerald disassembly that made much of this research possible
- **claydolwithexplosion (Mettrich)** - Compiled and documented ACE research in the reference materials and reading through the great disassembly by pret, reading disassembly

## Technical References

- Pokemon Emerald save structure: 128KB, dual save slots (A/B), 14 sections per slot
- PC Box data spans sections 5-13
- Pokemon data: 80 bytes (box) / 100 bytes (party), encrypted with PID^OTID XOR key
- Box names: 9 bytes each, 14 boxes, stored at offset 0x8344 in PC data

## License

This project is for educational purposes. Pokemon is a trademark of Nintendo/Game Freak/The Pokemon Company.

## Disclaimer

Use at your own risk. Always backup your save files before modification. This tool modifies save data which may cause unintended effects in-game.
