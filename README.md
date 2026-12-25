# Expressive Select Card

A slim dropdown card for Home Assistant, made to sit among [expressive-slider-card](https://github.com/drae/expressive-slider-card) rows. The arrow is a separate piece, and the open menu joins onto the field. The card fills whatever width it is given.

It is a single plain JavaScript file with no dependencies, and works with `select` and `input_select` entities.

## Installation

### Manual

1. Copy `expressive-select-card.js` to `/config/www/` (any subfolder works).
2. Add a dashboard resource of type **JavaScript module**:
   ```
   /local/expressive-select-card.js?v=1
   ```
3. Raise `?v=` whenever you replace the file, then hard-refresh the browser.

### HACS

Add this repository as a custom repository, with the category **Dashboard**.

## Use

```yaml
type: custom:expressive-select-card
entity: select.kitchen_wake_word
name: Wake word
```

| Key | Default | Description |
| --- | --- | --- |
| `entity` | required | A `select` or `input_select` entity. |
| `name` | entity name | The text above the field. Tapping it opens the entity's details. |

Options are shown with Home Assistant's own translations. A choice shows at once, and goes back if the entity doesn't take it within 5 seconds.

Keyboard: the up and down arrows open the menu and move through it, Home and End jump to the ends, Enter chooses, and Escape closes the menu.

## Theme

The card uses the theme's `--primary-text-color` and the same background as the slider's track. Set `expressive-select-on` in a theme to change the chosen item's colour, `rgb(90, 125, 77)` by default.

## Tests

```sh
npm install
npm test
```

Copyright (c) 2026 Paul Owen. SPDX-License-Identifier: BSD-3-Clause
